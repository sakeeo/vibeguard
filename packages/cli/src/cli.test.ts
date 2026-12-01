import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { validateScanResult } from "@vibeguard/core";
import { afterEach, describe, expect, it } from "vitest";
import { main } from "./cli.js";

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
function repo(files: Record<string, string>): string {
  const d = mkdtempSync(join(tmpdir(), "vg-cli-"));
  dirs.push(d);
  for (const [p, c] of Object.entries(files)) {
    mkdirSync(dirname(join(d, p)), { recursive: true });
    writeFileSync(join(d, p), c);
  }
  return d;
}
async function run(args: string[]) {
  let out = "";
  let err = "";
  const code = await main(args, { stdout: (s) => (out += s), stderr: (s) => (err += s), env: { NO_COLOR: "1" } });
  return { code, out, err };
}

const AI_ROUTE = { "app/api/chat/route.ts": `import OpenAI from "openai";\nexport async function POST(req: Request) {\n  return Response.json(await new OpenAI().chat.completions.create({ model: "m", messages: [] }));\n}\n` };

describe("vibeguard CLI", () => {
  it("scan pretty: ringkasan nilai & temuan; kode keluar 1 karena Tinggi ≥ ambang default (high)", async () => {
    const r = await run(["scan", repo(AI_ROUTE), "--offline"]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("VG-AI-001");
    expect(r.out).toMatch(/Nilai C/);
    // eslint-disable-next-line no-control-regex -- sengaja: menyaring/memeriksa karakter kontrol (FR-17)
    expect(r.out).not.toMatch(/\u001b\[/); // NO_COLOR dihormati
  });

  it("--fail-on critical → kode 0 bila tak ada Kritis; --fail-on none → selalu 0", async () => {
    expect((await run(["scan", repo(AI_ROUTE), "--offline", "--fail-on", "critical"])).code).toBe(0);
    expect((await run(["scan", repo(AI_ROUTE), "--offline", "--fail-on", "none"])).code).toBe(0);
  });

  it("--format json → ScanResult valid sesuai kontrak", async () => {
    const r = await run(["scan", repo(AI_ROUTE), "--offline", "--format", "json"]);
    const v = validateScanResult(JSON.parse(r.out));
    expect(v.ok ? [] : v.errors).toEqual([]);
  });

  it("--format sarif ke file + json ke file sekaligus", async () => {
    const dir = repo(AI_ROUTE);
    const base = join(dir, "hasil");
    const r = await run(["scan", dir, "--offline", "--format", "sarif", "--format", "json", "--output", base]);
    expect(r.code).toBe(1);
    const sarif = JSON.parse(readFileSync(`${base}.sarif`, "utf8"));
    expect(sarif.version).toBe("2.1.0");
    expect(sarif.runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri).toBe("app/api/chat/route.ts");
    expect(JSON.parse(readFileSync(`${base}.json`, "utf8")).findings).toHaveLength(1);
  });

  it("kesalahan pemakaian → kode 3", async () => {
    expect((await run(["scan", "--format", "xml"])).code).toBe(3);
    expect((await run(["scan", "/folder/tidak/ada", "--offline"])).code).toBe(3);
    expect((await run(["entah"])).code).toBe(3);
    expect((await run(["scan", repo({}), "--fail-on", "parah"])).code).toBe(3);
  });

  it("scan-url tanpa --i-own-this ditolak (FR-23) → kode 3", async () => {
    const r = await run(["scan-url", "https://example.com/"]);
    expect(r.code).toBe(3);
    expect(r.err).toMatch(/--i-own-this/);
  });

  it("scan-url ke alamat internal → ditolak (kode 3)", async () => {
    const r = await run(["scan-url", "http://169.254.169.254/", "--i-own-this"]);
    expect(r.code).toBe(3);
    expect(r.err).toMatch(/ditolak/);
  });

  it("rules list & version", async () => {
    const rules = await run(["rules", "list"]);
    expect(rules.code).toBe(0);
    expect(rules.out).toContain("VG-SUPA-001");
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
    expect((await run(["version"])).out).toContain(`vibeguard ${pkg.version} `);
  });
});

describe("ui: menemukan dashboard", () => {
  it("paket npm: dashboard/ standalone; clone repo: apps/web", async () => {
    const { findDashboard } = await import("./ui.js");
    const pkg = mkdtempSync(join(tmpdir(), "vg-ui-"));
    mkdirSync(join(pkg, "dashboard", "apps", "web"), { recursive: true });
    writeFileSync(join(pkg, "dashboard", "start.mjs"), "");
    writeFileSync(join(pkg, "dashboard", "apps", "web", "server.js"), "");
    mkdirSync(join(pkg, "dist"));
    const npm = findDashboard(join(pkg, "dist"), false);
    expect(npm?.mode).toBe("standalone");
    expect(npm?.env["VIBEGUARD_STANDALONE_SERVER"]).toBe(join(pkg, "dashboard", "apps", "web", "server.js"));
    expect(npm?.env["VIBEGUARD_CORPUS_DIR"]).toBe(join(pkg, "dashboard", "corpus"));
    rmSync(pkg, { recursive: true, force: true });

    const clone = mkdtempSync(join(tmpdir(), "vg-clone-"));
    mkdirSync(join(clone, "apps", "web", "scripts"), { recursive: true });
    writeFileSync(join(clone, "apps", "web", "scripts", "start.mjs"), "");
    mkdirSync(join(clone, "packages", "cli", "dist"), { recursive: true });
    const repo = findDashboard(join(clone, "packages", "cli", "dist"), true);
    expect(repo?.mode).toBe("dev");
    expect(repo?.launcher).toBe(join(clone, "apps", "web", "scripts", "start.mjs"));
    rmSync(clone, { recursive: true, force: true });
    expect(findDashboard(tmpdir(), false)).toBeNull();
  });

  it("Chromium belum ada → petunjuk install-browser, kode 3", async () => {
    const { isBrowserMissing, BROWSER_HINT } = await import("./browser.js");
    expect(isBrowserMissing(new Error("browserType.launch: Executable doesn't exist at /x"))).toBe(true);
    expect(isBrowserMissing(new Error("ECONNRESET"))).toBe(false);
    expect(BROWSER_HINT).toContain("install-browser");
  });
});
