import type { ScanResult } from "@vibeguard/core";
import { describe, expect, it } from "vitest";
import { renderReportHtml } from "./present.js";

const xss = `"><script>alert(1)</script><img src=x onerror=alert(2)>`;
const result: ScanResult = {
  id: "scn_00000000000000000001",
  schemaVersion: "1.0.0",
  projectId: null,
  target: { type: "url", value: `https://evil.example/${xss}` },
  mode: "passive",
  status: "partial",
  score: { grade: "D", points: 60, formulaVersion: "1.0" },
  counts: { critical: 1, high: 0, medium: 0, low: 0, info: 0 },
  tools: [],
  findings: [
    {
      id: "fnd_00000000000000000001",
      ruleId: "VG-SEC-001",
      title: `Secret ${xss}`,
      severity: "critical",
      owasp: ["A04:2025"],
      cwe: ["CWE-798"],
      source: "rule-engine",
      location: { url: `https://evil.example/${xss}.js` },
      evidence: xss,
      fingerprint: "a".repeat(64),
      remediation: { summary: "Rotasi key", sql: "select 1 </pre><script>x</script>" },
      status: "open",
    },
  ],
  truncated: false,
  expiresAt: "2027-01-01T00:00:00.000Z",
};

describe("renderReportHtml", () => {
  const html = renderReportHtml(result);
  it("teks dari target di-escape: tidak ada tag/handler yang bisa jalan", () => {
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<img/i);
    expect(html).not.toMatch(/<[^>]*\sonerror=/i); // hanya boleh muncul sebagai teks ter-escape
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });
  it("CSP mematikan skrip & sumber luar; memuat nilai, catatan batas, label parsial", () => {
    expect(html).toContain(`content="default-src 'none'; style-src 'unsafe-inline'"`);
    expect(html).toContain("Ada celah kritis, data pengguna berisiko");
    expect(html).toContain("bukan jaminan keamanan penuh");
    expect(html).toContain("parsial");
  });
});
