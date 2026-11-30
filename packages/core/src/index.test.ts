import { describe, expect, it } from "vitest";
import { CORE_VERSION } from "./index.js";

describe("core", () => {
  it("mengekspor versi paket", () => {
    expect(CORE_VERSION).toBe("0.1.0");
  });
});
