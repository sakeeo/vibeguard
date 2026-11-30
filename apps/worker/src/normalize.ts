import { fingerprint, maskSecret, newId, validateFinding, type Finding } from "@vibeguard/core";
import type { RawFinding } from "@vibeguard/scanner";

export type MarkStatus = "open" | "not_an_issue" | "accepted_risk";

export interface NormalizeContext {
  /** ID aturan yang ada di katalog (tabel rules). */
  knownRules: Set<string>;
  /** Tanda pengguna per fingerprint untuk target ini (FR-08). */
  marks: Map<string, MarkStatus>;
}

/**
 * RawFinding → Finding: samarkan secret (FR-11), beri ID & fingerprint, terapkan tanda pengguna,
 * validasi terhadap skema kontrak. Temuan yang tidak valid dibuang (dihitung, tidak dilempar).
 */
export function normalizeFindings(raws: RawFinding[], ctx: NormalizeContext): { findings: Finding[]; dropped: number } {
  const out = new Map<string, Finding>();
  let dropped = 0;
  for (const raw of raws) {
    if (!ctx.knownRules.has(raw.ruleId)) {
      dropped += 1;
      continue;
    }
    const evidence = raw.secret !== undefined ? maskSecret(raw.secret) : raw.evidence;
    const fp = fingerprint(raw.ruleId, raw.location, evidence);
    const candidate: Record<string, unknown> = {
      id: newId("fnd"),
      ruleId: raw.ruleId,
      title: raw.title,
      severity: raw.severity,
      owasp: raw.owasp,
      cwe: raw.cwe,
      source: raw.source,
      confidence: raw.confidence ?? "firm",
      location: raw.location,
      fingerprint: fp,
      remediation: raw.remediation,
      status: ctx.marks.get(fp) ?? "open",
    };
    if (evidence !== undefined) candidate["evidence"] = evidence;
    if (raw.vuln !== undefined) candidate["vuln"] = raw.vuln;
    const v = validateFinding(candidate);
    if (!v.ok) {
      dropped += 1;
      continue;
    }
    if (!out.has(fp)) out.set(fp, v.value);
  }
  return { findings: [...out.values()], dropped };
}
