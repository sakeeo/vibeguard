import { describe, expect, it } from "vitest";
import { f, rep } from "../../test/builders.js";
import type { Finding } from "../schema/types.gen.js";
import { computeScore } from "./score.js";

describe("computeScore — vektor uji SCORING_SPEC §7", () => {
  it.each<[string, Finding[], { failedCategories?: string[] }, string, number]>([
    ["1 kosong", [], {}, "A", 100],
    ["2 rendah+info", [f("low"), f("info")], {}, "A", 99],
    ["3 tinggi", [f("high")], {}, "C", 85],
    ["4 kritis", [f("critical")], {}, "D", 60],
    ["5 10x kritis satu aturan", rep(10, () => f("critical", { ruleId: "VG-SUPA-001" })), {}, "E", 20],
    ["6 2 kritis beda aturan", [f("critical", { ruleId: "VG-SUPA-001" }), f("critical", { ruleId: "VG-SEC-001" })], {}, "E", 20],
    ["7 3 kritis beda aturan", ["VG-SUPA-001", "VG-SEC-001", "VG-FB-001"].map((r) => f("critical", { ruleId: r })), {}, "F", 0],
    ["8 kritis tentative", [f("critical", { ruleId: "VG-PAY-001", confidence: "tentative" })], {}, "B", 80],
    ["9 tinggi accepted_risk", [f("high", { status: "accepted_risk" })], {}, "A", 100],
    ["10 parsial A01", [], { failedCategories: ["A01"] }, "B", 100],
    ["11 parsial DEP saja", [], { failedCategories: ["A03"] }, "A", 100],
    ["12 2T sama + 3S sama", [...rep(2, () => f("high", { ruleId: "VG-HDR-002" })), ...rep(3, () => f("medium", { ruleId: "VG-HDR-003" }))], {}, "C", 60],
  ])("%s", (_n, input, opts, grade, points) => {
    expect(computeScore(input, opts)).toEqual({ grade, points, formulaVersion: "1.0" });
  });
});

describe("computeScore — kasus tepi", () => {
  it("fingerprint ganda dihitung sekali", () => {
    const one = f("high", { fingerprint: "a".repeat(64) });
    expect(computeScore([one, { ...one, id: "fnd_zzzzzzzzzzzzzzzzzzzz" }])).toEqual(computeScore([one]));
  });

  it("keparahan campuran dalam satu aturan dibatasi 2× penalti tertinggi", () => {
    const mixed = [f("critical", { ruleId: "VG-SUPA-001" }), ...rep(3, () => f("high", { ruleId: "VG-SUPA-001" }))];
    expect(computeScore(mixed).points).toBe(20); // 40+45=85 → batas 80
  });

  it("fixed dan not_an_issue tidak dihitung", () => {
    expect(computeScore([f("critical", { status: "fixed" }), f("high", { status: "not_an_issue" })])).toEqual({
      grade: "A",
      points: 100,
      formulaVersion: "1.0",
    });
  });

  it("10 kritis satu aturan tidak memicu F dari langkah 1 (hanya ≥3 aturan berbeda)", () => {
    const r = computeScore(rep(10, () => f("critical", { ruleId: "VG-SUPA-001" })));
    expect(r.grade).toBe("E");
  });

  it("kritis tentative tidak ikut dihitung untuk batas F", () => {
    const list = [
      f("critical", { ruleId: "VG-SUPA-001" }),
      f("critical", { ruleId: "VG-SEC-001" }),
      f("critical", { ruleId: "VG-PAY-001", confidence: "tentative" }),
    ];
    // poin 100-40-40-20 = 0 → F dari band; tetapi cap langkah 1 = D (hanya 2 aturan non-tentative)
    expect(computeScore(list)).toEqual({ grade: "F", points: 0, formulaVersion: "1.0" });
  });

  it("parsial A04/A02 juga membatasi ke B", () => {
    expect(computeScore([], { failedCategories: ["A04"] }).grade).toBe("B");
    expect(computeScore([], { failedCategories: ["A02"] }).grade).toBe("B");
  });
});
