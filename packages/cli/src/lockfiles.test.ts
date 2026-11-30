import { describe, expect, it } from "vitest";
import { osvSeverity, parseLockfile } from "./lockfiles.js";

describe("parseLockfile", () => {
  it("package-lock v3", () => {
    const lock = JSON.stringify({ lockfileVersion: 3, packages: { "": { name: "app" }, "node_modules/lodash": { version: "4.17.20" }, "node_modules/a/node_modules/lodash": { version: "4.17.21" } } });
    expect(parseLockfile("package-lock.json", lock)).toEqual([{ name: "lodash", version: "4.17.20" }, { name: "lodash", version: "4.17.21" }]);
  });
  it("pnpm-lock v9 (termasuk scoped & peer suffix)", () => {
    const lock = "lockfileVersion: '9.0'\n\npackages:\n\n  '@types/node@22.20.7':\n    resolution: {}\n\n  lodash@4.17.20:\n    resolution: {}\n\nsnapshots:\n\n  react-dom@19.3.1(react@19.3.1): {}\n";
    expect(parseLockfile("pnpm-lock.yaml", lock)).toEqual([{ name: "@types/node", version: "22.20.7" }, { name: "lodash", version: "4.17.20" }]);
  });
  it("yarn.lock v1", () => {
    const lock = '"lodash@^4.17.0", lodash@^4.17.19:\n  version "4.17.20"\n  resolved "x"\n\n"@babel/core@^7.0.0":\n  version "7.24.0"\n';
    expect(parseLockfile("yarn.lock", lock)).toEqual([{ name: "lodash", version: "4.17.20" }, { name: "@babel/core", version: "7.24.0" }]);
  });
});

describe("osvSeverity", () => {
  it("GHSA database_specific.severity → keparahan VibeGuard; tanpa data → sedang", () => {
    expect(osvSeverity({ database_specific: { severity: "CRITICAL" } })).toBe("critical");
    expect(osvSeverity({ database_specific: { severity: "MODERATE" } })).toBe("medium");
    expect(osvSeverity({})).toBe("medium");
  });
});

describe("queryOsv: ketahanan jaringan", () => {
  it("querybatch gagal sesaat → dicoba ulang; detail gagal → ID tetap dilaporkan", async () => {
    const { queryOsv } = await import("./lockfiles.js");
    let batchCalls = 0;
    const fetchImpl = (async (url: string) => {
      if (String(url).endsWith("/querybatch")) {
        batchCalls += 1;
        if (batchCalls === 1) throw new Error("ConnectTimeoutError");
        return new Response(JSON.stringify({ results: [{ vulns: [{ id: "GHSA-aaaa" }] }] }));
      }
      throw new Error("detail putus");
    }) as unknown as typeof fetch;
    const r = await queryOsv([{ name: "x", version: "1.0.0" }], fetchImpl, 200, { attempts: 3, baseMs: 1 });
    expect(batchCalls).toBe(2);
    expect(r.get("x@1.0.0")).toEqual([{ id: "GHSA-aaaa" }]);
  });
});
