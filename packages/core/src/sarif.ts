import type { Finding, ScanResult } from "./schema/types.gen.js";

/** Profil SARIF 2.1.0 VibeGuard (INTERFACE_CONTRACT §4). */
export const SARIF_SCHEMA = "https://json.schemastore.org/sarif-2.1.0.json";
const SECURITY_SEVERITY: Record<Finding["severity"], string> = { critical: "9.5", high: "8.0", medium: "5.5", low: "3.0", info: "0.0" };
const LEVEL: Record<Finding["severity"], "error" | "warning" | "note"> = { critical: "error", high: "error", medium: "warning", low: "note", info: "note" };
export const SARIF_MAX_BYTES = 10 * 1024 * 1024;

export interface SarifOptions {
  toolVersion: string;
  informationUri?: string;
  /** Batas ukuran (default 10 MB, FR-09). */
  maxBytes?: number;
}

function rule(f: Finding) {
  return {
    id: f.ruleId,
    shortDescription: { text: f.title },
    fullDescription: { text: f.title },
    help: { text: f.remediation.summary, markdown: f.remediation.summary },
    properties: {
      tags: ["security", ...f.owasp.map((o) => `owasp-${o}`), ...f.cwe],
      "security-severity": SECURITY_SEVERITY[f.severity],
    },
  };
}

function location(f: Finding) {
  if (f.location.file) {
    return {
      physicalLocation: {
        artifactLocation: { uri: f.location.file.replace(/\\/g, "/").replace(/^\.\//, "") },
        ...(f.location.line ? { region: { startLine: f.location.line, ...(f.location.column ? { startColumn: f.location.column } : {}) } } : {}),
      },
    };
  }
  const name = f.location.url ?? f.location.dbObject ?? f.location.component ?? "unknown";
  return { logicalLocations: [{ fullyQualifiedName: name, kind: f.location.url ? "resource" : "module" }] };
}

function result(f: Finding) {
  return {
    ruleId: f.ruleId,
    level: LEVEL[f.severity],
    message: { text: f.evidence ? `${f.title} — ${f.evidence}` : f.title },
    locations: [location(f)],
    partialFingerprints: { "vibeguard/v1": f.fingerprint },
    properties: {
      severity: f.severity,
      owasp: f.owasp,
      ...(f.vuln ? { cvss4: f.vuln.cvss4, epss: f.vuln.epss, kev: f.vuln.kev, ids: f.vuln.ids } : {}),
    },
  };
}

/**
 * Bangun SARIF dari ScanResult. Hanya temuan `open`. ID aturan unik. Bila > batas ukuran,
 * temuan info lalu low dibuang dan run.properties.truncated = true.
 */
export function buildSarif(scan: ScanResult, opts: SarifOptions) {
  const max = opts.maxBytes ?? SARIF_MAX_BYTES;
  let findings = scan.findings.filter((f) => (f.status ?? "open") === "open");
  let truncated = false;
  const build = () => {
    const rules = [...new Map(findings.map((f) => [f.ruleId, rule(f)])).values()].sort((a, b) => a.id.localeCompare(b.id));
    return {
      $schema: SARIF_SCHEMA,
      version: "2.1.0" as const,
      runs: [
        {
          tool: { driver: { name: "VibeGuard", version: opts.toolVersion, informationUri: opts.informationUri ?? "https://github.com/sakeeo/vibeguard", rules } },
          results: findings.map(result),
          properties: { target: scan.target, scanId: scan.id, ...(truncated ? { truncated: true } : {}) },
        },
      ],
    };
  };
  let sarif = build();
  for (const drop of ["info", "low"] as const) {
    if (Buffer.byteLength(JSON.stringify(sarif)) <= max) break;
    findings = findings.filter((f) => f.severity !== drop);
    truncated = true;
    sarif = build();
  }
  return sarif;
}
