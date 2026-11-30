import { describe, expect, it } from "vitest";
import valid from "../../test/fixtures/finding.valid.json" with { type: "json" };
import { validateFinding, validateScanResult } from "./validate.js";

const clone = <T>(x: T): T => structuredClone(x);

describe("validateFinding", () => {
  it("menerima temuan valid", () => {
    expect(validateFinding(valid)).toMatchObject({ ok: true });
  });

  it("menolak properti tambahan dan menyebut namanya", () => {
    const res = validateFinding({ ...clone(valid), extra: 1 });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors[0]).toContain("extra");
  });

  it.each([
    ["owasp kosong", { owasp: [] }],
    ["ruleId salah format", { ruleId: "VG-X-1" }],
    ["id salah format", { id: "fnd_ABC" }],
    ["severity tak dikenal", { severity: "urgent" }],
    ["fingerprint bukan hex 64", { fingerprint: "abc" }],
  ])("menolak %s", (_n, patch) => {
    expect(validateFinding({ ...clone(valid), ...patch }).ok).toBe(false);
  });

  it("pesan galat menyebut path field", () => {
    const res = validateFinding({ ...clone(valid), location: { url: "bukan url" } });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.join(" ")).toContain("/location/url");
  });
});

describe("validateScanResult", () => {
  const scan = {
    id: "scn_abcdefghij0123456789",
    schemaVersion: "1.0.0",
    projectId: null,
    target: { type: "url", value: "https://app.example.com" },
    mode: "passive",
    status: "completed",
    score: { grade: "D", points: 60, formulaVersion: "1.0" },
    counts: { critical: 1, high: 0, medium: 0, low: 0, info: 0 },
    tools: [{ name: "gitleaks", version: "8.30.1", status: "ok", durationMs: 1200 }],
    findings: [valid],
    truncated: false,
    expiresAt: "2027-03-01T00:00:00Z",
  };

  it("menerima hasil scan valid beserta temuan di dalamnya", () => {
    expect(validateScanResult(scan).ok).toBe(true);
  });

  it("menolak temuan tidak valid di dalam hasil scan", () => {
    const bad = { ...clone(scan), findings: [{ ...clone(valid), severity: "x" }] };
    const res = validateScanResult(bad);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.join(" ")).toContain("/findings/0/severity");
  });
});
