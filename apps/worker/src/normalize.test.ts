import type { RawFinding } from "@vibeguard/scanner";
import { describe, expect, it } from "vitest";
import { normalizeFindings } from "./normalize.js";

// Key dummy dirakit saat runtime supaya pola secret tidak ada di source (push protection).
const SECRET = ["sk", "live", "ABCDEFGHIJKLMNOPQRSTUVWX1234"].join("_");
const raw = (over: Partial<RawFinding> = {}): RawFinding => ({
  ruleId: "VG-SEC-001",
  title: "Secret di bundle frontend",
  severity: "critical",
  owasp: ["A04:2025"],
  cwe: ["CWE-798"],
  source: "rule-engine",
  location: { url: "https://app.example.com/static/app.js" },
  secret: SECRET,
  remediation: { summary: "Rotasi key dan pindahkan ke server" },
  ...over,
});
const KNOWN = new Set(["VG-SEC-001", "VG-HDR-001"]);

describe("normalizeFindings", () => {
  it("menyamarkan secret, memberi ID/fingerprint, lolos validasi skema", () => {
    const { findings, dropped } = normalizeFindings([raw()], { knownRules: KNOWN, marks: new Map() });
    expect(dropped).toBe(0);
    const f = findings[0]!;
    expect(f.id).toMatch(/^fnd_[a-z0-9]{20}$/);
    expect(f.fingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(f.evidence).toBe("sk_l…1234");
    expect(f.confidence).toBe("firm");
    expect(f.status).toBe("open");
    expect(JSON.stringify(findings)).not.toContain(SECRET);
  });

  it("fingerprint ganda dalam satu scan digabung", () => {
    const { findings } = normalizeFindings([raw(), raw()], { knownRules: KNOWN, marks: new Map() });
    expect(findings).toHaveLength(1);
  });

  it("tanda pengguna (FR-08) diterapkan berdasarkan fingerprint", () => {
    const first = normalizeFindings([raw()], { knownRules: KNOWN, marks: new Map() }).findings[0]!;
    const marks = new Map([[first.fingerprint, "not_an_issue" as const]]);
    expect(normalizeFindings([raw()], { knownRules: KNOWN, marks }).findings[0]?.status).toBe("not_an_issue");
  });

  it("temuan dengan aturan tak dikenal atau tidak valid dibuang dan dihitung", () => {
    const { findings, dropped } = normalizeFindings(
      [raw({ ruleId: "VG-XXX-999" }), raw({ owasp: [] }), raw({ ruleId: "VG-HDR-001", secret: undefined as never, evidence: "header hilang" })],
      { knownRules: KNOWN, marks: new Map() },
    );
    expect(dropped).toBe(2);
    expect(findings.map((f) => f.ruleId)).toEqual(["VG-HDR-001"]);
    expect(findings[0]?.evidence).toBe("header hilang");
  });
});
