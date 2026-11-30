import type { Finding } from "../schema/types.gen.js";
import { SEVERITY_ORDER } from "./formula.js";

const CONFIDENCE_ORDER = ["confirmed", "firm", "tentative"] as const;

/** A01..A10 → 1..10, LLM01..LLM10 → 11..20, lainnya di akhir. */
function owaspRank(x: Finding): number {
  const first = x.owasp[0];
  const m = /^(A|LLM)(\d{2}):/.exec(first);
  if (!m) return 99;
  return (m[1] === "A" ? 0 : 10) + Number(m[2]);
}

function compare(a: Finding, b: Finding): number {
  return (
    SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) ||
    Number(b.vuln?.kev === true) - Number(a.vuln?.kev === true) ||
    (b.vuln?.epss ?? 0) - (a.vuln?.epss ?? 0) ||
    CONFIDENCE_ORDER.indexOf(a.confidence ?? "firm") - CONFIDENCE_ORDER.indexOf(b.confidence ?? "firm") ||
    owaspRank(a) - owaspRank(b) ||
    a.ruleId.localeCompare(b.ruleId) ||
    a.fingerprint.localeCompare(b.fingerprint)
  );
}

/** Urutan temuan sesuai SCORING_SPEC §4. Tidak memutasi input. */
export const rankFindings = (findings: Finding[]): Finding[] => [...findings].sort(compare);

/** "3 temuan teratas" untuk paket gratis (FR-21). */
export const topFindings = (findings: Finding[], n = 3): Finding[] => rankFindings(findings).slice(0, n);
