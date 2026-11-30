import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadRetireRepository } from "./rules/dependencies.js";

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), "vg-retire-"));
  dirs.push(d);
  return d;
};

describe("loadRetireRepository (NFR-12: pembaruan harian)", () => {
  it("unduh sekali lalu pakai cache selama masih segar", async () => {
    const dir = tmp();
    let calls = 0;
    const fetchImpl = (async () => {
      calls += 1;
      return new Response(JSON.stringify({ jquery: { vulnerabilities: [] } }));
    }) as typeof fetch;
    await loadRetireRepository({ cacheDir: dir, fetchImpl });
    const repo = await loadRetireRepository({ cacheDir: dir, fetchImpl });
    expect(calls).toBe(1);
    expect(Object.keys(repo)).toEqual(["jquery"]);
  });

  it("jaringan gagal → pakai cache lama; tanpa cache → galat jelas", async () => {
    const dir = tmp();
    const ok = (async () => new Response(JSON.stringify({ a: {} }))) as typeof fetch;
    const down = (async () => {
      throw new Error("offline");
    }) as typeof fetch;
    await loadRetireRepository({ cacheDir: dir, fetchImpl: ok });
    expect(Object.keys(await loadRetireRepository({ cacheDir: dir, fetchImpl: down, maxAgeMs: 0 }))).toEqual(["a"]);
    await expect(loadRetireRepository({ cacheDir: tmp(), fetchImpl: down })).rejects.toThrow(/tidak tersedia/);
  });
});
