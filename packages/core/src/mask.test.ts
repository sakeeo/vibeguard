import { describe, expect, it } from "vitest";
import { maskSecret } from "./mask.js";

describe("maskSecret (FR-11)", () => {
  it.each([
    ["sk_live_abcdefghijkl1234", "sk_l…1234"], // gitleaks:allow (data uji dummy)
    ["abcdefghijkl", "abcd…ijkl"],
    ["abcdefghijk", "****"],
    ["", "****"],
    ["🔑🔑🔑🔑abcdefgh🔑🔑🔑🔑", "🔑🔑🔑🔑…🔑🔑🔑🔑"],
  ])("%s → %s", (input, expected) => {
    expect(maskSecret(input)).toBe(expected);
  });

  it("tidak pernah mengembalikan nilai utuh", () => {
    const secret = "x".repeat(4) + "RAHASIA-TENGAH" + "y".repeat(4);
    expect(maskSecret(secret)).not.toContain("RAHASIA");
  });
});
