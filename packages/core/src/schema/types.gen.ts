/* eslint-disable */
// FILE HASIL GENERATE — jangan diubah manual. Sumber: packages/core/schema/*.schema.json

export interface Finding {
  id: string;
  ruleId: string;
  title: string;
  severity: "critical" | "high" | "medium" | "low" | "info";
  /**
   * @minItems 1
   */
  owasp: [string, ...string[]];
  /**
   * @minItems 1
   */
  cwe: [string, ...string[]];
  source: "rule-engine" | "gitleaks" | "nuclei" | "trivy" | "osv-scanner" | "retirejs" | "splinter" | "opengrep";
  confidence?: "confirmed" | "firm" | "tentative";
  location: {
    url?: string;
    file?: string;
    line?: number;
    column?: number;
    /**
     * mis. public.profiles
     */
    dbObject?: string;
    /**
     * mis. lodash@4.17.20
     */
    component?: string;
  };
  /**
   * SELALU tersamarkan (FR-11). Tidak pernah berisi data target.
   */
  evidence?: string;
  /**
   * Hanya untuk temuan library (FR-05)
   */
  vuln?: {
    /**
     * CVE-/GHSA-/OSV id
     */
    ids?: string[];
    cvss4?: number;
    cvssVector?: string;
    epss?: number;
    kev?: boolean;
    fixedIn?: string;
  };
  fingerprint: string;
  remediation: {
    summary: string;
    sql?: string;
    code?: string;
    aiPrompt?: string;
    docs?: string[];
  };
  explanation?: {
    lay?: string;
    technical?: string;
    generatedBy?: "llm" | "template";
  };
  status: "open" | "fixed" | "not_an_issue" | "accepted_risk";
  statusReason?: string;
  firstSeenAt?: string;
  lastSeenAt?: string;
}

/**
 * Disusun dari contoh di INTERFACE_CONTRACT §1.2.
 */
export interface ScanResult {
  id: string;
  schemaVersion: "1.0.0";
  projectId: string | null;
  target: {
    type: "url" | "repo" | "supabase";
    value: string;
  };
  mode: "passive";
  status: "queued" | "running" | "completed" | "partial" | "failed";
  score?: {
    grade: "A" | "B" | "C" | "D" | "E" | "F";
    points: number;
    formulaVersion: string;
  };
  counts: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    info: number;
  };
  tools: {
    name: string;
    version: string;
    status: "ok" | "failed" | "timeout" | "skipped";
    durationMs?: number;
  }[];
  findings: Finding[];
  truncated: boolean;
  startedAt?: string;
  completedAt?: string;
  expiresAt: string;
}
