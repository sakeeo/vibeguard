/**
 * Perekam lab S1 lokal (ADR-0019), tanpa deploy.
 *
 * Aplikasi rentan buatan sendiri di `labs/s1/<lab>/` disajikan oleh server HTTP lokal, lalu direkam dengan
 * perekam korpus yang sama dengan `vibeguard corpus record`. Satu-satunya pengecualian: fetcher hanya untuk tes
 * yang memetakan semua host ke 127.0.0.1 (ditolak saat NODE_ENV=production), sehingga tidak ada request yang
 * keluar dari mesin ini. Secret di lab ditulis sebagai {{PLACEHOLDER}} dan diisi nilai acak saat server berjalan.
 *
 * Tes biasa hanya memeriksa definisi lab. Untuk merekam ulang ke corpus/:
 *   VG_RECORD_LABS=1 pnpm vitest run packages/cli/src/labs.record.test.ts
 */
import { randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser, type BrowserHandle } from "@vibeguard/collector";
import { createSafeFetcher, DomainRateLimiter } from "@vibeguard/net";
import { materialize } from "@vibeguard/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { recordCase } from "./corpus.js";

const LABS = fileURLToPath(new URL("../../../labs/s1/", import.meta.url));
const CORPUS = fileURLToPath(new URL("../../../corpus/", import.meta.url));

interface Lab {
  description: string;
  origin: string;
  headers: Record<string, string>;
  cookies?: string[];
  routes?: Record<string, { file: string; type: string }>;
  notFound?: { status: number; file?: string; body?: string; type: string };
  expect: { present: { ruleId: string; severity?: string }[]; absent: string[] };
}

const labNames = readdirSync(LABS).filter((d) => statSync(join(LABS, d)).isDirectory()).sort();
const loadLab = (name: string) => JSON.parse(readFileSync(join(LABS, name, "lab.json"), "utf8")) as Lab;

const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".map": "application/json" };
const rand = (n: number) => randomBytes(n).toString("base64url").replace(/[-_]/g, "x").slice(0, n);

/** Server satu lab. Hanya `index.html`, `assets/`, dan route di lab.json yang disajikan. */
async function serveLab(name: string, lab: Lab): Promise<{ server: Server; port: number }> {
  const dir = join(LABS, name);
  const cache = new Map<string, string>();
  const read = (file: string) => {
    if (!cache.has(file)) cache.set(file, materialize(readFileSync(join(dir, file), "utf8")).replace(/\{\{DB_PASSWORD\}\}/g, () => rand(24)));
    return cache.get(file) as string;
  };
  const server = createServer((req, res) => {
    const path = new URL(req.url ?? "/", "http://lab").pathname;
    const route = lab.routes?.[path];
    const base = { ...lab.headers };
    if (path === "/") {
      res.writeHead(200, { ...base, "content-type": TYPES[".html"], ...(lab.cookies ? { "set-cookie": lab.cookies } : {}) });
      return void res.end(req.method === "HEAD" ? undefined : read("index.html"));
    }
    if (route) return void res.writeHead(200, { ...base, "content-type": route.type }).end(read(route.file));
    const rel = normalize(path).replace(/^\/+/, "");
    if (rel.startsWith("assets/") && existsSync(join(dir, rel))) {
      return void res.writeHead(200, { ...base, "content-type": TYPES[extname(rel)] ?? "application/octet-stream" }).end(read(rel));
    }
    const nf = lab.notFound ?? { status: 404, body: "Not Found", type: "text/plain" };
    res.writeHead(nf.status, { ...base, "content-type": nf.type }).end(nf.file ? read(nf.file) : (nf.body ?? ""));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return { server, port: (server.address() as AddressInfo).port };
}

describe("definisi lab S1", () => {
  it("ada 6 lab, masing-masing punya index.html dan label expect dari desain", () => {
    expect(labNames).toHaveLength(6);
    for (const name of labNames) {
      const lab = loadLab(name);
      expect(existsSync(join(LABS, name, "index.html")), name).toBe(true);
      expect(lab.description.length, name).toBeGreaterThan(20);
      expect(lab.expect.present.length + lab.expect.absent.length, name).toBeGreaterThan(0);
      for (const r of Object.values(lab.routes ?? {})) expect(existsSync(join(LABS, name, r.file)), `${name}: ${r.file}`).toBe(true);
    }
  });

  it("tidak ada secret asli di sumber lab (hanya placeholder)", () => {
    const secretLike = /\b(sk-proj-[A-Za-z0-9_-]{20,}|sk_live_[A-Za-z0-9]{20,}|Mid-server-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{10,}\.eyJ)/;
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
    for (const file of walk(LABS)) expect(secretLike.test(readFileSync(file, "utf8")), file).toBe(false);
  });
});

describe.skipIf(process.env["VG_RECORD_LABS"] !== "1")("rekam lab S1 ke corpus/", () => {
  let browser: BrowserHandle;
  beforeAll(async () => {
    browser = await launchBrowser();
  });
  afterAll(async () => {
    await browser?.close();
  });

  it.each(labNames)("%s", async (name) => {
    const lab = loadLab(name);
    const { server, port } = await serveLab(name, lab);
    const fetcher = createSafeFetcher({
      resolver: async () => [{ address: "127.0.0.1", family: 4 }],
      allowAddressForTests: (ip) => ip === "127.0.0.1",
      allowPortForTests: port,
      rateLimiter: new DomainRateLimiter(0),
      timeoutMs: 5_000,
    });
    try {
      const r = await recordCase(`http://${name}.example:${port}/`, {
        name: `s1-${name}`,
        outDir: CORPUS,
        source: "S1",
        origin: lab.origin,
        labelledBy: "Software Engineering (desain lab), menunggu tinjauan pemilik",
        notes: `${lab.description} Lab lokal tanpa deploy; label expect berasal dari desain lab, bukan hasil scanner.`,
        expect: lab.expect,
        fetcher,
        browser,
      });
      expect(r.requests).toBeGreaterThan(0);
    } finally {
      await fetcher.close();
      await new Promise<void>((res) => server.close(() => res()));
    }
  }, 60_000);
});
