import { describe, expect, it } from "vitest";
import { f } from "../../test/builders.js";
import { rankFindings, topFindings } from "./rank.js";

describe("rankFindings (SCORING_SPEC §4)", () => {
  it("urut keparahan lebih dulu", () => {
    const list = [f("low"), f("critical"), f("medium")];
    expect(rankFindings(list).map((x) => x.severity)).toEqual(["critical", "medium", "low"]);
  });

  it("KEV lalu EPSS menurun (tanpa EPSS = 0)", () => {
    const a = f("high", { vuln: { epss: 0.9 } });
    const b = f("high", { vuln: { kev: true, epss: 0.1 } });
    const c = f("high");
    expect(rankFindings([c, a, b])).toEqual([b, a, c]);
  });

  it("confidence: confirmed > firm > tentative (default firm)", () => {
    const t = f("high", { confidence: "tentative" });
    const c = f("high", { confidence: "confirmed" });
    const { confidence: _drop, ...noConf } = f("high");
    expect(rankFindings([t, noConf, c])).toEqual([c, noConf, t]);
  });

  it("OWASP: A01 < A10 < LLM*", () => {
    const llm = f("high", { owasp: ["LLM10:2025"] });
    const a10 = f("high", { owasp: ["A10:2025"] });
    const a01 = f("high", { owasp: ["A01:2025"] });
    expect(rankFindings([llm, a10, a01])).toEqual([a01, a10, llm]);
  });

  it("seri penuh → urut ruleId lalu fingerprint (stabil)", () => {
    const x = f("high", { ruleId: "VG-B-001", fingerprint: "b".repeat(64) });
    const y = f("high", { ruleId: "VG-A-001", fingerprint: "c".repeat(64) });
    const z = f("high", { ruleId: "VG-A-001", fingerprint: "a".repeat(64) });
    expect(rankFindings([x, y, z])).toEqual([z, y, x]);
  });

  it("tidak memutasi input; topFindings default 3", () => {
    const list = [f("low"), f("critical"), f("medium"), f("high")];
    const copy = [...list];
    expect(topFindings(list).map((x) => x.severity)).toEqual(["critical", "high", "medium"]);
    expect(list).toEqual(copy);
  });
});
