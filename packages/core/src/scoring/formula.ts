import type { Finding } from "../schema/types.gen.js";

export type Severity = Finding["severity"];
export type Grade = "A" | "B" | "C" | "D" | "E" | "F";

/** Konstanta rumus SCORING_SPEC v1.0. Kalibrasi = tambah versi baru, jangan ubah yang ini. */
export const FORMULA_V1_0 = {
  version: "1.0",
  penalty: { critical: 40, high: 15, medium: 5, low: 1, info: 0 } satisfies Record<Severity, number>,
  perRuleCapMultiplier: 2,
  tentativeFactor: 0.5,
  bands: [
    [90, "A"],
    [75, "B"],
    [60, "C"],
    [40, "D"],
    [20, "E"],
    [0, "F"],
  ] as ReadonlyArray<readonly [number, Grade]>,
  /** Batas langkah 1 berdasarkan temuan terberat (non-tentative). */
  criticalRulesForF: 3,
  /** Kategori yang, bila alatnya gagal, membuat nilai tidak boleh A. */
  partialCapCategories: ["A01", "A02", "A04"],
} as const;

export const SEVERITY_ORDER: readonly Severity[] = ["critical", "high", "medium", "low", "info"];
export const GRADE_ORDER: readonly Grade[] = ["A", "B", "C", "D", "E", "F"];
