import { describe, expect, it } from "vitest";
import { fingerprint, normalizeLocation } from "./fingerprint.js";

describe("normalizeLocation", () => {
  it("URL: host huruf kecil, tanpa query/fragment/garis miring akhir", () => {
    const a = normalizeLocation({ url: "https://App.Example.com/a/?x=1#y" });
    expect(a).toBe(normalizeLocation({ url: "https://app.example.com/a" }));
    expect(a).toBe("https://app.example.com/a");
  });

  it("URL root tetap '/'", () => {
    expect(normalizeLocation({ url: "https://a.com" })).toBe("https://a.com/");
  });

  it("path file: backslash, './' dan nomor baris diabaikan", () => {
    expect(normalizeLocation({ file: "src\\a.ts", line: 3 })).toBe(
      normalizeLocation({ file: "./src/a.ts", line: 99, column: 7 }),
    );
    expect(normalizeLocation({ file: "./src/a.ts" })).toBe("src/a.ts");
  });

  it("dbObject dan component dipertahankan apa adanya", () => {
    expect(normalizeLocation({ dbObject: "public.Profiles" })).toBe("public.Profiles");
    expect(normalizeLocation({ component: "lodash@4.17.20" })).toBe("lodash@4.17.20");
  });

  it("urutan kunci tetap: url|file|dbObject|component", () => {
    expect(normalizeLocation({ component: "c@1", url: "https://a.com/x", dbObject: "public.t" })).toBe(
      "https://a.com/x|public.t|c@1",
    );
  });
});

describe("fingerprint", () => {
  const loc = { url: "https://a.com/x" };
  it("sha256 hex 64", () => {
    expect(fingerprint("VG-SUPA-001", loc, "ey…Qk")).toMatch(/^[a-f0-9]{64}$/);
  });
  it("ruleId berbeda → fingerprint berbeda", () => {
    expect(fingerprint("VG-SUPA-001", loc)).not.toBe(fingerprint("VG-SUPA-005", loc));
  });
  it("evidence undefined sama dengan string kosong; spasi dinormalisasi", () => {
    expect(fingerprint("VG-A-001", loc)).toBe(fingerprint("VG-A-001", loc, ""));
    expect(fingerprint("VG-A-001", loc, "  a   b ")).toBe(fingerprint("VG-A-001", loc, "a b"));
  });
  it("stabil walau baris bergeser", () => {
    expect(fingerprint("VG-A-001", { file: "a.ts", line: 1 })).toBe(fingerprint("VG-A-001", { file: "a.ts", line: 50 }));
  });
});
