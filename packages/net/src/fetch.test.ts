import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSafeFetcher, type Resolver } from "./fetch.js";
import { DomainRateLimiter } from "./rate-limit.js";

// Server uji di 127.0.0.1. Nama host "uji.example" di-resolve ke sana lewat resolver tiruan,
// dan hanya alamat itu yang diizinkan lewat celah khusus tes `allowAddressForTests`.
let server: Server;
let port = 0;
const seen: { method: string; headers: Record<string, unknown>; url: string }[] = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    seen.push({ method: req.method ?? "", headers: req.headers, url: req.url ?? "" });
    const u = req.url ?? "/";
    if (u === "/redir-internal") return void res.writeHead(302, { location: "http://169.254.169.254/latest" }).end();
    if (u === "/redir-localhost") return void res.writeHead(302, { location: `http://localhost:${port}/` }).end();
    if (u === "/redir-ok") return void res.writeHead(301, { location: "/final" }).end();
    if (u === "/redir-other") return void res.writeHead(302, { location: `http://lain.example:${port}/final` }).end();
    if (u.startsWith("/loop")) return void res.writeHead(302, { location: `/loop${u.length}` }).end();
    if (u === "/big") return void res.end(Buffer.alloc(2_000_000, 97));
    if (u === "/slow") return void setTimeout(() => res.end("late"), 3_000);
    res.writeHead(200, { "content-type": "text/plain", "x-test": "1", "set-cookie": ["a=1; HttpOnly", "b=2"] }).end(`ok ${req.method}`);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as AddressInfo).port;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

const resolveTo = (ips: string[]): Resolver => async () => ips.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));

function fetcher(resolver: Resolver = resolveTo(["127.0.0.1"]), extra = {}) {
  return createSafeFetcher({
    resolver,
    allowAddressForTests: (ip) => ip === "127.0.0.1",
    allowPortForTests: port,
    rateLimiter: new DomainRateLimiter(0),
    timeoutMs: 1_000,
    maxBytes: 1_000_000,
    ...extra,
  });
}
const url = (path: string, host = "uji.example") => `http://${host}:${port}${path}`;

describe("safeFetch", () => {
  it("GET berhasil, header huruf kecil, User-Agent VibeGuard", async () => {
    const res = await fetcher().fetch(url("/"));
    expect(res.status).toBe(200);
    expect(res.headers["x-test"]).toBe("1");
    expect(res.setCookies).toEqual(["a=1; HttpOnly", "b=2"]);
    expect(res.body?.toString()).toBe("ok GET");
    expect(String(seen.at(-1)?.headers["user-agent"])).toMatch(/^VibeGuard\/1\.0 \(\+https:\/\//);
  });

  it("validate memakai kebijakan yang sama", () => {
    expect(() => fetcher().validate("http://127.0.0.1/")).toThrow(/ditolak/);
    expect(fetcher().validate(url("/x")).pathname).toBe("/x");
  });

  it("HEAD tanpa body", async () => {
    const res = await fetcher().fetch(url("/"), { method: "HEAD" });
    expect(res.status).toBe(200);
    expect(res.body).toBeUndefined();
  });

  it("method selain GET/HEAD ditolak sebelum request", async () => {
    const before = seen.length;
    await expect(fetcher().fetch(url("/"), { method: "POST" as never })).rejects.toThrow(/GET\/HEAD/);
    expect(seen.length).toBe(before);
  });

  it("DNS rebinding: salah satu hasil resolve internal → ditolak", async () => {
    await expect(fetcher(resolveTo(["93.184.216.34", "10.0.0.1"])).fetch(url("/"))).rejects.toThrow(/ditolak/);
  });

  it("host yang resolve ke metadata cloud ditolak", async () => {
    await expect(fetcher(resolveTo(["169.254.169.254"])).fetch(url("/"))).rejects.toThrow(/ditolak/);
  });

  it("redirect ke IP metadata / localhost ditolak", async () => {
    await expect(fetcher().fetch(url("/redir-internal"))).rejects.toThrow(/ditolak/);
    await expect(fetcher().fetch(url("/redir-localhost"))).rejects.toThrow(/ditolak/);
  });

  it("redirect valid diikuti dan dicatat", async () => {
    const res = await fetcher().fetch(url("/redir-ok"));
    expect(res.status).toBe(200);
    expect(res.url).toBe(url("/final"));
    expect(res.redirects).toEqual([url("/redir-ok")]);
  });

  it("header rahasia dibuang saat redirect pindah origin", async () => {
    await fetcher().fetch(url("/redir-other"), { headers: { apikey: "anon", authorization: "Bearer x" } });
    const last = seen.at(-1);
    expect(last?.url).toBe("/final");
    expect(last?.headers["apikey"]).toBeUndefined();
    expect(last?.headers["authorization"]).toBeUndefined();
  });

  it("redirect berantai dibatasi", async () => {
    await expect(fetcher().fetch(url("/loop"))).rejects.toThrow(/redirect/);
  });

  it("body melebihi batas → dipotong dengan tanda truncated", async () => {
    const res = await fetcher().fetch(url("/big"));
    expect(res.body?.length).toBe(1_000_000);
    expect(res.truncated).toBe(true);
  });

  it("timeout", async () => {
    await expect(fetcher().fetch(url("/slow"))).rejects.toThrow(/timeout|aborted/i);
  });

  it("celah khusus tes tidak boleh dipakai di produksi", () => {
    const prev = process.env["NODE_ENV"];
    process.env["NODE_ENV"] = "production";
    try {
      expect(() => fetcher()).toThrow(/produksi/);
    } finally {
      process.env["NODE_ENV"] = prev;
    }
  });
});
