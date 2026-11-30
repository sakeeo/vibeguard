import type { Finding } from "../schema/types.gen.js";
import { FORMULA_V1_0, GRADE_ORDER, SEVERITY_ORDER, type Grade, type Severity } from "./formula.js";

export interface ScoreOptions {
  /** Kategori OWASP (mis. "A01") yang alat pemeriksanya gagal — scan parsial. */
  failedCategories?: string[];
}

export interface Score {
  grade: Grade;
  points: number;
  formulaVersion: "1.0";
}

const F = FORMULA_V1_0;
const worse = (a: Grade, b: Grade): Grade => (GRADE_ORDER.indexOf(a) >= GRADE_ORDER.indexOf(b) ? a : b);
const maxSeverity = (list: Finding[]): Severity =>
  list.reduce<Severity>((m, x) => (SEVERITY_ORDER.indexOf(x.severity) < SEVERITY_ORDER.indexOf(m) ? x.severity : m), "info");

function bandOf(points: number): Grade {
  for (const [min, grade] of F.bands) if (points >= min) return grade;
  return "F";
}

/** Langkah 1: batas nilai dari temuan terberat yang bukan tentative. */
function capOf(counted: Finding[]): Grade {
  const firm = counted.filter((x) => x.confidence !== "tentative");
  const criticalRules = new Set(firm.filter((x) => x.severity === "critical").map((x) => x.ruleId));
  if (criticalRules.size >= F.criticalRulesForF) return "F";
  if (criticalRules.size > 0) return "D";
  if (firm.some((x) => x.severity === "high")) return "C";
  if (firm.some((x) => x.severity === "medium")) return "B";
  return "A";
}

/** Nilai A–F sesuai SCORING_SPEC v1.0 (§2–3). Fungsi murni. */
export function computeScore(findings: Finding[], opts: ScoreOptions = {}): Score {
  // §2: hanya open, fingerprint ganda dihitung sekali
  const seen = new Set<string>();
  const counted = findings.filter((x) => {
    if ((x.status ?? "open") !== "open" || seen.has(x.fingerprint)) return false;
    seen.add(x.fingerprint);
    return true;
  });

  // Langkah 2: penalti per aturan, tentative ×0,5 sebelum batas 2×
  const byRule = new Map<string, Finding[]>();
  for (const x of counted) byRule.set(x.ruleId, [...(byRule.get(x.ruleId) ?? []), x]);
  let totalPenalty = 0;
  for (const group of byRule.values()) {
    const raw = group.reduce(
      (sum, x) => sum + F.penalty[x.severity] * (x.confidence === "tentative" ? F.tentativeFactor : 1),
      0,
    );
    totalPenalty += Math.min(raw, F.penalty[maxSeverity(group)] * F.perRuleCapMultiplier);
  }
  const points = Math.max(0, Math.round(100 - totalPenalty));

  // Langkah 3 + nilai akhir = terburuk dari band, cap, dan cap parsial
  let grade = worse(bandOf(points), capOf(counted));
  const failed = opts.failedCategories ?? [];
  if (failed.some((c) => (F.partialCapCategories as readonly string[]).includes(c))) grade = worse(grade, "B");

  return { grade, points, formulaVersion: F.version };
}
