import { describe, expect, it } from "vitest";
import { f } from "../test/builders.js";
import { buildSarif, SARIF_SCHEMA } from "./sarif.js";
import type { ScanResult } from "./schema/types.gen.js";

const scan = (findings: ScanResult["findings"]): ScanResult => ({
  id: "scn_00000000000000000001",
  schemaVersion: "1.0.0",
  projectId: null,
  target: { type: "url", value: "https://app.example.com/" },
  mode: "passive",
  status: "completed",
  counts: { critical: 0, high: 0, medium: 0, low: 0, info: 0 },
  tools: [],
  findings,
  truncated: false,
  expiresAt: "2027-01-01T00:00:00.000Z",
});

describe("buildSarif (FR-09, INTERFACE_CONTRACT §4)", () => {
  it("$schema, versi, ID aturan unik, level & security-severity, fingerprint", () => {
    const s = buildSarif(scan([f("critical", { ruleId: "VG-SEC-001" }), f("critical", { ruleId: "VG-SEC-001" }), f("medium", { ruleId: "VG-HDR-003" })]), { toolVersion: "0.1.0" });
    expect(s.$schema).toBe(SARIF_SCHEMA);
    expect(s.version).toBe("2.1.0");
    const run = s.runs[0]!;
    expect(run.tool.driver.rules.map((r) => r.id)).toEqual(["VG-HDR-003", "VG-SEC-001"]);
    expect(run.tool.driver.rules[1]?.properties["security-severity"]).toBe("9.5");
    expect(run.results.map((r) => r.level)).toEqual(["error", "error", "warning"]);
    expect(run.results[0]?.partialFingerprints["vibeguard/v1"]).toMatch(/^[a-f0-9]{64}$/);
  });

  it("lokasi URL → logicalLocations; lokasi file → physicalLocation relatif", () => {
    const s = buildSarif(scan([f("low", { location: { url: "https://a.com/x.js" } }), f("low", { location: { file: "./src\\app.ts", line: 12 } })]), { toolVersion: "0.1.0" });
    const [a, b] = s.runs[0]!.results;
    expect(a?.locations[0]).toEqual({ logicalLocations: [{ fullyQualifiedName: "https://a.com/x.js", kind: "resource" }] });
    expect(b?.locations[0]).toEqual({ physicalLocation: { artifactLocation: { uri: "src/app.ts" }, region: { startLine: 12 } } });
  });

  it("temuan yang ditandai bukan masalah/risiko diterima tidak diekspor", () => {
    const s = buildSarif(scan([f("high", { status: "not_an_issue" }), f("high", { status: "accepted_risk" }), f("high")]), { toolVersion: "0.1.0" });
    expect(s.runs[0]!.results).toHaveLength(1);
  });

  it("melebihi batas ukuran → buang info lalu low, tandai truncated", () => {
    const many = [...Array.from({ length: 50 }, () => f("info")), ...Array.from({ length: 50 }, () => f("low")), f("critical")];
    const s = buildSarif(scan(many), { toolVersion: "0.1.0", maxBytes: 4_000 });
    expect(s.runs[0]!.results.map((r) => r.properties.severity)).toEqual(["critical"]);
    expect(s.runs[0]!.properties).toMatchObject({ truncated: true });
  });
});
