import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RawFinding } from "@vibeguard/scanner";
import { afterEach, describe, expect, it } from "vitest";
import { createVulnEnricher, prioritize } from "./enrich.js";

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), "vg-enrich-"));
  dirs.push(d);
  return d;
};
const dep = (severity: RawFinding["severity"], ids: string[]): RawFinding => ({
  ruleId: "VG-DEP-002",
  title: "x",
  severity,
  owasp: ["A03:2025"],
  cwe: ["CWE-1395"],
  source: "osv-scanner",
  location: { component: "pkg@1.0.0" },
  remediation: { summary: "perbarui" },
  vuln: { ids },
});

describe("prioritize (FR-05, SCORING_SPEC §1.2)", () => {
  it("CVE di CISA KEV → Kritis; EPSS ≥ 0,5 naik satu tingkat; lainnya tetap", () => {
    const kev = new Set(["CVE-2021-44228"]);
    const epss = new Map([["CVE-2020-11111", 0.62], ["CVE-2020-22222", 0.07]]);
    expect(prioritize(dep("medium", ["GHSA-x", "CVE-2021-44228"]), kev, epss)).toMatchObject({ severity: "critical", vuln: { kev: true } });
    expect(prioritize(dep("medium", ["CVE-2020-11111"]), kev, epss)).toMatchObject({ severity: "high", vuln: { kev: false, epss: 0.62 } });
    expect(prioritize(dep("high", ["CVE-2020-11111"]), kev, epss).severity).toBe("critical");
    expect(prioritize(dep("low", ["CVE-2020-22222"]), kev, epss)).toMatchObject({ severity: "low", vuln: { epss: 0.07 } });
  });
});

describe("createVulnEnricher", () => {
  it("KEV di-cache harian; EPSS dibatch; hanya ID CVE yang dikirim", async () => {
    const calls: string[] = [];
    const fetchImpl = (async (url: string) => {
      calls.push(String(url));
      if (String(url).includes("cisa.gov")) return new Response(JSON.stringify({ vulnerabilities: [{ cveID: "CVE-2021-44228" }] }));
      return new Response(JSON.stringify({ status: "OK", data: [{ cve: "CVE-2020-11111", epss: "0.61" }] }));
    }) as unknown as typeof fetch;
    const dir = tmp();
    const e1 = createVulnEnricher({ cacheDir: dir, fetchImpl });
    const out = await e1.enrich([dep("medium", ["CVE-2021-44228"]), dep("medium", ["CVE-2020-11111"]), dep("low", ["GHSA-only"])]);
    expect(out.map((f) => f.severity)).toEqual(["critical", "high", "low"]);
    const e2 = createVulnEnricher({ cacheDir: dir, fetchImpl });
    await e2.enrich([dep("medium", ["CVE-2021-44228"])]);
    expect(calls.filter((u) => u.includes("cisa.gov"))).toHaveLength(1); // cache dipakai
    const epssCall = calls.find((u) => u.includes("api.first.org")) ?? "";
    expect(decodeURIComponent(epssCall)).toMatch(/cve=CVE-2021-44228,CVE-2020-11111$/);
  });

  it("sumber tidak terjangkau → temuan dikembalikan apa adanya (scan tidak gagal)", async () => {
    const down = (async () => { throw new Error("offline"); }) as typeof fetch;
    const input = [dep("medium", ["CVE-2020-11111"])];
    const out = await createVulnEnricher({ cacheDir: tmp(), fetchImpl: down }).enrich(input);
    expect(out[0]?.severity).toBe("medium");
  });

  it("temuan non-dependensi tidak disentuh", async () => {
    const f = { ...dep("medium", []), ruleId: "VG-SEC-001", vuln: undefined };
    const out = await createVulnEnricher({ cacheDir: tmp(), fetchImpl: (async () => new Response("{}")) as unknown as typeof fetch }).enrich([f]);
    expect(out[0]).toEqual(f);
  });
});
