import { buildSarif, newId, type Finding, type ScanResult } from "@vibeguard/core";
import type { ToolRun } from "@vibeguard/scanner";
import { createRequire } from "node:module";

/** Satu sumber kebenaran: package.json (src/ dan dist/ sama-sama satu tingkat di bawahnya). */
export const VERSION: string = (createRequire(import.meta.url)("../package.json") as { version: string }).version;

export interface EngineSummary {
  targetType: "repo" | "url";
  target: string;
  findings: Finding[];
  runs: ToolRun[];
  partial: boolean;
  score: { grade: "A" | "B" | "C" | "D" | "E" | "F"; points: number; formulaVersion: "1.0" };
  counts: ScanResult["counts"];
}

/** Bentuk ScanResult (INTERFACE_CONTRACT §1.2) untuk output JSON/SARIF CLI. */
export function toScanResult(s: EngineSummary, startedAt: Date): ScanResult {
  return {
    id: newId("scn"),
    schemaVersion: "1.0.0",
    projectId: null,
    target: { type: s.targetType, value: s.target.slice(0, 2048) },
    mode: "passive",
    status: s.partial ? "partial" : "completed",
    score: s.score,
    counts: s.counts,
    tools: s.runs.map((r) => ({ name: r.name, version: r.version, status: r.status, durationMs: r.durationMs })),
    findings: s.findings,
    truncated: false,
    startedAt: startedAt.toISOString(),
    completedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 90 * 864e5).toISOString(),
  };
}

export function toSarif(r: ScanResult) {
  return buildSarif(r, { toolVersion: VERSION });
}

const GRADE_TEXT: Record<string, string> = {
  A: "Aman untuk pemeriksaan dasar",
  B: "Cukup aman, ada perbaikan kecil",
  C: "Ada celah serius, perbaiki sebelum promosi",
  D: "Ada celah kritis, data pengguna berisiko",
  E: "Sangat berisiko, perbaiki segera",
  F: "Sangat berisiko, perbaiki segera",
};
const SEV: Record<Finding["severity"], [string, string]> = {
  critical: ["Kritis", "31"],
  high: ["Tinggi", "33"],
  medium: ["Sedang", "33"],
  low: ["Rendah", "34"],
  info: ["Info", "90"],
};

export function formatPretty(r: ScanResult, color: boolean): string {
  const c = (code: string, s: string) => (color ? `\u001b[${code}m${s}\u001b[0m` : s);
  const grade = r.score?.grade ?? "-";
  const lines = [
    "",
    c("1", `◆ VibeGuard ${VERSION}`) + `  ${r.target.value}`,
    "",
    `  ${c("1", `Nilai ${grade}`)} — ${GRADE_TEXT[grade] ?? ""}`,
    `  Kritis ${r.counts.critical} · Tinggi ${r.counts.high} · Sedang ${r.counts.medium} · Rendah ${r.counts.low}${r.status === "partial" ? c("33", "  · penilaian belum lengkap (parsial)") : ""}`,
    "",
  ];
  for (const f of r.findings) {
    const [label, code] = SEV[f.severity];
    const loc = f.location.file ? `${f.location.file}${f.location.line ? `:${f.location.line}` : ""}` : (f.location.url ?? f.location.dbObject ?? f.location.component ?? "");
    const status = (f.status ?? "open") !== "open" ? c("90", ` [${f.status}]`) : f.confidence === "tentative" ? c("90", " [dugaan]") : "";
    lines.push(`  ${c(code, label.padEnd(6))}  ${f.title}${status}`);
    lines.push(`          ${c("90", `${f.ruleId} · ${loc}`)}`);
    lines.push(`          ${f.remediation.summary}`);
    lines.push(`          ${c("90", `fingerprint ${f.fingerprint.slice(0, 16)}… (tambahkan ke .vibeguardignore bila bukan masalah)`)}`);
    lines.push("");
  }
  if (r.findings.length === 0) lines.push("  Tidak ada temuan.", "");
  lines.push(c("90", "  Skor ini mencakup pemeriksaan otomatis, bukan jaminan keamanan penuh."), "");
  return lines.join("\n");
}
