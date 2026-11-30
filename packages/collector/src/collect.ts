import { TargetRejectedError, type SafeFetcher } from "@vibeguard/net";
import { chromium, type Browser, type Route } from "playwright-core";

/** Hasil pengumpulan halaman untuk aturan web pasif. Tidak memuat nilai cookie. */
export interface CollectedPage {
  url: string;
  finalUrl: string;
  status: number;
  headers: Record<string, string>;
  /** HTML mentah dokumen utama (bukan isi data backend). */
  html: string;
  scripts: { url: string | null; content: string }[];
  cookies: CookieInfo[];
  blocked: { url: string; reason: BlockReason }[];
  truncated: boolean;
}

export interface CookieInfo {
  name: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite: string | null;
}

export type BlockReason = "method" | "policy" | "resource-type" | "navigation" | "websocket" | "limit" | "error";

export interface BrowserHandle {
  browser: Browser;
  close(): Promise<void>;
}

export interface CollectOptions {
  browser: BrowserHandle;
  fetcher: SafeFetcher;
  timeoutMs?: number;
  maxScripts?: number;
  maxScriptBytes?: number;
  maxRequests?: number;
}

/** Jenis request yang diteruskan. Gambar, CSS, font, media, dll. tidak dibutuhkan aturan → diblokir. */
const ALLOWED_TYPES = new Set(["document", "script", "xhr", "fetch"]);
const DROP_HEADERS = new Set(["content-length", "content-encoding", "transfer-encoding", "set-cookie", "connection"]);

export async function launchBrowser(): Promise<BrowserHandle> {
  const browser = await chromium.launch({ headless: true, args: ["--disable-dev-shm-usage"] });
  return { browser, close: () => browser.close() };
}

/** Ambil nama dan flag cookie dari header Set-Cookie. Nilai sengaja dibuang. */
export function parseCookieFlags(setCookies: string[]): CookieInfo[] {
  return setCookies.map((raw) => {
    const [pair = "", ...attrs] = raw.split(";").map((s) => s.trim());
    const name = pair.split("=")[0] ?? "";
    const lower = attrs.map((a) => a.toLowerCase());
    const sameSite = lower.find((a) => a.startsWith("samesite="))?.split("=")[1] ?? null;
    return { name, secure: lower.includes("secure"), httpOnly: lower.includes("httponly"), sameSite };
  });
}

/**
 * Buka halaman di Chromium headless. SEMUA request browser dicegat dan dijalankan ulang lewat
 * safe fetcher (GET/HEAD, anti-SSRF, rate limit), sehingga browser tidak pernah membuka
 * koneksi jaringan sendiri (ADR-0004).
 */
export async function collectPage(url: string, opts: CollectOptions): Promise<CollectedPage> {
  const target = opts.fetcher.validate(url).toString();
  const maxScripts = opts.maxScripts ?? 50;
  const maxScriptBytes = opts.maxScriptBytes ?? 2_000_000;
  const maxRequests = opts.maxRequests ?? 100;
  const timeoutMs = opts.timeoutMs ?? 45_000;

  const context = await opts.browser.browser.newContext({
    acceptDownloads: false,
    serviceWorkers: "block",
    javaScriptEnabled: true,
    userAgent: "VibeGuard/1.0 (+https://github.com/sakeeo/vibeguard)",
  });
  const scripts: CollectedPage["scripts"] = [];
  const blocked: CollectedPage["blocked"] = [];
  let main: Awaited<ReturnType<SafeFetcher["fetch"]>> | undefined;
  let mainError: unknown;
  let requests = 0;
  let truncated = false;

  const block = async (route: Route, reason: BlockReason) => {
    blocked.push({ url: route.request().url(), reason });
    await route.abort("blockedbyclient").catch(() => undefined);
  };

  try {
    await context.routeWebSocket(/.*/, (ws) => {
      blocked.push({ url: ws.url(), reason: "websocket" });
      void ws.close();
    });
    await context.route("**/*", async (route) => {
      const req = route.request();
      const isMainDoc = req.resourceType() === "document" && main === undefined && req.url() === target;
      if (req.resourceType() === "document" && !isMainDoc) return block(route, "navigation");
      if (!ALLOWED_TYPES.has(req.resourceType())) return block(route, "resource-type");
      const method = req.method();
      if (method !== "GET" && method !== "HEAD") return block(route, "method");
      if (++requests > maxRequests) {
        truncated = true;
        return block(route, "limit");
      }
      try {
        const res = await opts.fetcher.fetch(req.url(), { method });
        if (isMainDoc) main = res;
        if (req.resourceType() === "script" && res.body && scripts.length < maxScripts) {
          scripts.push({ url: req.url(), content: res.body.subarray(0, maxScriptBytes).toString("utf8") });
          if (res.body.length > maxScriptBytes || res.truncated) truncated = true;
        }
        const headers = Object.fromEntries(Object.entries(res.headers).filter(([k]) => !DROP_HEADERS.has(k)));
        await route.fulfill({ status: res.status, headers, body: res.body ?? Buffer.alloc(0) });
      } catch (err) {
        if (isMainDoc) mainError = err;
        await block(route, err instanceof TargetRejectedError ? "policy" : "error");
      }
    });

    const page = await context.newPage();
    page.setDefaultTimeout(timeoutMs);
    try {
      await page.goto(target, { waitUntil: "load", timeout: timeoutMs });
    } catch (err) {
      // Galat dokumen utama dari safe fetcher lebih informatif daripada galat navigasi browser.
      throw mainError ?? err;
    }
    await page.waitForLoadState("networkidle", { timeout: Math.min(5_000, timeoutMs) }).catch(() => undefined);

    if (!main) throw new Error("dokumen utama gagal diambil");
    const inline = await page.$$eval("script:not([src])", (els) => els.map((e) => e.textContent ?? ""));
    for (const content of inline) {
      if (content.trim() && scripts.length < maxScripts) scripts.push({ url: null, content: content.slice(0, maxScriptBytes) });
    }
    const m = main as NonNullable<typeof main>;
    return {
      url: target,
      finalUrl: m.url,
      status: m.status,
      headers: m.headers,
      html: (m.body ?? Buffer.alloc(0)).toString("utf8"),
      scripts,
      cookies: parseCookieFlags(m.setCookies),
      blocked,
      truncated: truncated || m.truncated,
    };
  } finally {
    await context.close().catch(() => undefined);
  }
}
