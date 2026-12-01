import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createSafeFetcher, DomainRateLimiter } from "@vibeguard/net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BrowserMissingError, collectPage, launchBrowser, launchBrowserDeferred, type BrowserHandle } from "./collect.js";

// Server uji 127.0.0.1; host "app.example" di-resolve ke sana lewat resolver tiruan dan
// diizinkan hanya lewat celah khusus tes di safe fetcher.
let server: Server;
let port = 0;
const hits: { method: string; url: string }[] = [];
let browser: BrowserHandle;

const PAGE = (p: number) => `<!doctype html><html><head><title>Uji</title>
<script src="/static/app.js"></script>
<script>window.INLINE_KEY = "inline-value";</script>
<link rel="stylesheet" href="/style.css"></head>
<body><img src="/logo.png"><a href="/file.zip" download id="dl">unduh</a>
<script>
  fetch("/api/data", { method: "POST", body: "x" }).catch(() => {});
  fetch("http://169.254.169.254/latest/meta-data/").catch(() => {});
  fetch("http://app.example:${p}/api/ok").then(r => r.text()).then(t => { document.body.dataset.api = t; });
  try { new WebSocket("ws://app.example:${p}/ws"); } catch {}
  document.getElementById("dl").click();
</script></body></html>`;

beforeAll(async () => {
  server = createServer((req, res) => {
    hits.push({ method: req.method ?? "", url: req.url ?? "" });
    const u = req.url ?? "/";
    if (u === "/") {
      res.writeHead(200, {
        "content-type": "text/html",
        "x-frame-options": "DENY",
        "set-cookie": ["sb-session=RAHASIA-SESI; HttpOnly; Path=/", "theme=dark; Path=/"],
      });
      return void res.end(PAGE(port));
    }
    if (u === "/static/app.js") return void res.writeHead(200, { "content-type": "application/javascript" }).end('const k="sk_live_abc";');
    if (u === "/api/ok") return void res.writeHead(200, { "content-type": "text/plain" }).end("api-ok");
    if (u === "/file.zip") return void res.writeHead(200, { "content-type": "application/zip" }).end("PK");
    res.writeHead(404).end("nf");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as AddressInfo).port;
  browser = await launchBrowser();
});
afterAll(async () => {
  await browser?.close();
  await new Promise<void>((r) => server.close(() => r()));
});

const fetcher = () =>
  createSafeFetcher({
    resolver: async () => [{ address: "127.0.0.1", family: 4 }],
    allowAddressForTests: (ip) => ip === "127.0.0.1",
    allowPortForTests: port,
    rateLimiter: new DomainRateLimiter(0),
    timeoutMs: 5_000,
  });

describe("launchBrowser (T02 sandbox)", () => {
  it("mode off → tanpa sandbox; mode auto → sandbox bila tersedia, kalau tidak jatuh ke tanpa sandbox", async () => {
    const off = await launchBrowser("off");
    expect(off.sandboxed).toBe(false);
    await off.close();
    const auto = await launchBrowser("auto");
    expect(typeof auto.sandboxed).toBe("boolean");
    await auto.close();
  });
  it("mode dari env", async () => {
    const { sandboxModeFromEnv } = await import("./collect.js");
    expect(sandboxModeFromEnv({ VIBEGUARD_CHROMIUM_SANDBOX: "1" } as NodeJS.ProcessEnv)).toBe("on");
    expect(sandboxModeFromEnv({ VIBEGUARD_CHROMIUM_SANDBOX: "0" } as NodeJS.ProcessEnv)).toBe("off");
    expect(sandboxModeFromEnv({} as NodeJS.ProcessEnv)).toBe("auto");
  });
});

describe("launchBrowserDeferred (Chromium belum terpasang)", () => {
  const missing = async (): Promise<BrowserHandle> => {
    throw new Error("browserType.launch: Executable doesn't exist at /x/chrome-headless-shell");
  };
  it("dashboard tetap jalan; scan URL gagal dengan BrowserMissingError", async () => {
    const h = await launchBrowserDeferred("off", missing);
    expect(h.missing).toBe(true);
    await expect(h.browser.newContext()).rejects.toBeInstanceOf(BrowserMissingError);
    await h.close();
  });
  it("setelah install-browser, peluncuran berikutnya berhasil tanpa restart", async () => {
    let installed = false;
    const h = await launchBrowserDeferred("off", (m) => (installed ? launchBrowser(m) : missing()));
    installed = true;
    const ctx = await h.browser.newContext();
    expect(h.missing).toBe(false);
    await ctx.close();
    await h.close();
  });
  it("galat lain tidak disamarkan", async () => {
    await expect(launchBrowserDeferred("off", async () => { throw new Error("boom"); })).rejects.toThrow("boom");
  });
});

describe("collectPage", () => {
  it("mengumpulkan dokumen, header, skrip eksternal & inline, cookie tanpa nilai", async () => {
    hits.length = 0;
    const page = await collectPage(`http://app.example:${port}/`, { browser, fetcher: fetcher(), timeoutMs: 20_000 });
    expect(page.status).toBe(200);
    expect(page.headers["x-frame-options"]).toBe("DENY");
    expect(page.html).toContain("<title>Uji</title>");
    expect(page.scripts.find((s) => s.url?.endsWith("/static/app.js"))?.content).toContain("sk_live_abc");
    expect(page.scripts.some((s) => s.url === null && s.content.includes("INLINE_KEY"))).toBe(true);
    expect(page.cookies).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: "sb-session", httpOnly: true, secure: false })]),
    );
    expect(JSON.stringify(page.cookies)).not.toContain("RAHASIA-SESI");
    // fetch GET dari halaman diteruskan lewat safe fetcher
    expect(hits.some((h) => h.url === "/api/ok")).toBe(true);
  });

  it("memblokir non-GET, alamat internal, gambar/css, unduhan, dan websocket", async () => {
    hits.length = 0;
    const page = await collectPage(`http://app.example:${port}/`, { browser, fetcher: fetcher(), timeoutMs: 20_000 });
    expect(hits.every((h) => h.method === "GET" || h.method === "HEAD")).toBe(true);
    expect(hits.some((h) => h.url === "/logo.png" || h.url === "/style.css" || h.url === "/file.zip")).toBe(false);
    const reasons = Object.fromEntries(page.blocked.map((b) => [new URL(b.url).pathname, b.reason]));
    expect(reasons["/api/data"]).toBe("method");
    expect(reasons["/latest/meta-data/"]).toBe("policy");
    expect(reasons["/logo.png"]).toBe("resource-type");
  });

  it("URL target internal ditolak sebelum browser dibuka", async () => {
    await expect(collectPage("http://127.0.0.1/", { browser, fetcher: fetcher() })).rejects.toThrow(/ditolak/);
  });
});
