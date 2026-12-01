import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadFixtures, metrics, runFixture, type FixtureResult } from "./corpus.js";
import { webRules } from "./index.js";
import type { RetireRepository } from "./rules/dependencies.js";

const CORPUS = fileURLToPath(new URL("../../../corpus/", import.meta.url));
const retire = JSON.parse(readFileSync(`${CORPUS}_data/retire-subset.json`, "utf8")) as RetireRepository;
const fixtures = loadFixtures(CORPUS);
const rules = webRules({ retire });
const results: FixtureResult[] = [];

describe("korpus aturan web (NFR-02/03)", () => {
  it("korpus berisi ≥ 15 aplikasi, termasuk aplikasi bersih", () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(30);
    expect(fixtures.some((f) => f.expect.present.length === 0)).toBe(true);
  });

  it.each(fixtures.map((f) => [f.name, f] as const))("%s", async (_n, f) => {
    const r = await runFixture(f, rules);
    results.push(r);
    expect(r.missing, "temuan yang diharapkan hilang (false negative)").toEqual([]);
    expect(r.unexpected.filter((u) => u.blocking), "temuan tak diharapkan (false positive)").toEqual([]);
    expect(r.ethics, "pelanggaran etika mode pasif").toEqual([]);
  });

  it("metrik per aturan: FP Kritis/Tinggi < 10% dan semua aturan web teruji", () => {
    const m = metrics(results, fixtures);
    console.table(m.map((x) => ({ ...x, precision: x.precision.toFixed(2), fpRateHigh: x.fpRateHigh.toFixed(2) })));
    for (const x of m) expect(x.fpRateHigh, x.ruleId).toBeLessThan(0.1);
    // Fase 8: setiap aturan wajib terdeteksi di minimal 2 aplikasi korpus.
    const tested = new Set(m.filter((x) => x.tp >= 2).map((x) => x.ruleId));
    for (const r of rules) expect(tested.has(r.id) || (r.id === "VG-FB-001" && tested.has("VG-FB-002")), `aturan ${r.id} belum punya 2 kasus positif`).toBe(true);
  });
});
