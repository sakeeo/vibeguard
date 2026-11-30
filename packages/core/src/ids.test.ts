import { describe, expect, it } from "vitest";
import { newId } from "./ids.js";

describe("newId", () => {
  it.each(["fnd", "scn", "prj", "usr", "int", "ver", "tok"] as const)("format %s_ + 20 [a-z0-9]", (p) => {
    expect(newId(p)).toMatch(new RegExp(`^${p}_[a-z0-9]{20}$`));
  });

  it("10.000 ID unik", () => {
    const ids = new Set(Array.from({ length: 10_000 }, () => newId("fnd")));
    expect(ids.size).toBe(10_000);
  });

  it("distribusi karakter tidak bias kasar (tiap karakter muncul)", () => {
    const chars = new Set(Array.from({ length: 2_000 }, () => newId("fnd").slice(4)).join(""));
    expect(chars.size).toBe(36);
  });
});
