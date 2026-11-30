import { describe, expect, it } from "vitest";
import { evaluateLicense, findViolations } from "./license-check.mjs";

describe("evaluateLicense", () => {
  it.each([
    ["MIT", "allowed"],
    ["Apache-2.0", "allowed"],
    ["AGPL-3.0-only", "forbidden"],
    ["agpl-3.0-or-later", "forbidden"],
    ["AGPL-3.0", "forbidden"],
    ["Elastic-2.0", "forbidden"],
    ["SSPL-1.0", "forbidden"],
    ["(MIT OR AGPL-3.0)", "allowed"],
    ["(MIT AND AGPL-3.0)", "forbidden"],
    ["(AGPL-3.0-only OR Elastic-2.0)", "forbidden"],
    ["UNKNOWN", "unknown"],
    ["UNLICENSED", "unknown"],
    ["", "unknown"],
    ["bukan spdx sama sekali", "unknown"],
    ["SIL OPEN FONT LICENSE", "allowed"],
    ["SIL OPEN FONT LICENSE OR AGPL-3.0", "unknown"],
  ])("%s → %s", (spdx, expected) => {
    expect(evaluateLicense(spdx)).toBe(expected);
  });
});

describe("findViolations", () => {
  it("mengabaikan paket internal @vibeguard/* dan melaporkan sisanya", () => {
    const report = {
      MIT: [{ name: "ok-pkg", versions: ["1.0.0"] }],
      "AGPL-3.0": [{ name: "bad-pkg", versions: ["2.0.0"] }],
      Unknown: [
        { name: "@vibeguard/core", versions: ["0.1.0"] },
        { name: "mystery", versions: ["0.0.1"] },
      ],
    };
    expect(findViolations(report)).toEqual([
      { name: "bad-pkg", version: "2.0.0", license: "AGPL-3.0", verdict: "forbidden" },
      { name: "mystery", version: "0.0.1", license: "Unknown", verdict: "unknown" },
    ]);
  });
});
