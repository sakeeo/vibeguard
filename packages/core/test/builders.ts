import type { Finding } from "../src/schema/types.gen.js";

let seq = 0;

/** Builder temuan valid untuk tes. Fingerprint unik kecuali di-override. */
export function f(severity: Finding["severity"], overrides: Partial<Finding> = {}): Finding {
  seq += 1;
  const n = String(seq).padStart(20, "0");
  return {
    id: `fnd_${n}`,
    ruleId: "VG-HDR-001",
    title: "contoh",
    severity,
    owasp: ["A02:2025"],
    cwe: ["CWE-693"],
    source: "rule-engine",
    confidence: "firm",
    location: { url: `https://a.com/${seq}` },
    fingerprint: seq.toString(16).padStart(64, "0"),
    remediation: { summary: "perbaiki" },
    status: "open",
    ...overrides,
  };
}

export const rep = <T>(n: number, fn: () => T): T[] => Array.from({ length: n }, fn);
