import { lookup as dnsLookup } from "node:dns/promises";
import type { LookupAddress } from "node:dns";
import { Agent, request } from "undici";
import { HAPPY_EYEBALLS } from "./http.js";
import { isBlockedAddress, isTargetRejected, TargetRejectedError, validateTargetUrl } from "./policy.js";
import { DomainRateLimiter } from "./rate-limit.js";

export type Resolver = (hostname: string) => Promise<LookupAddress[]>;
export type SafeMethod = "GET" | "HEAD";

export const DEFAULT_USER_AGENT = "VibeGuard/1.0 (+https://github.com/sakeeo/vibeguard)";
const SECRET_HEADERS = new Set(["authorization", "apikey", "cookie", "x-api-key"]);
const REDIRECT_STATUS = new Set([301, 302, 303, 307, 308]);

export interface SafeFetcherOptions {
  userAgent?: string;
  rateLimiter?: DomainRateLimiter;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  resolver?: Resolver;
  /** HANYA untuk tes: izinkan alamat tertentu (mis. 127.0.0.1). Ditolak saat NODE_ENV=production. */
  allowAddressForTests?: (ip: string) => boolean;
  /** HANYA untuk tes: izinkan satu port non-standar. Ditolak saat NODE_ENV=production. */
  allowPortForTests?: number;
}

export interface SafeResponse {
  url: string;
  status: number;
  headers: Record<string, string>;
  body?: Buffer | undefined;
  /** Header Set-Cookie mentah (bisa lebih dari satu). Pemakai wajib membuang nilainya. */
  setCookies: string[];
  truncated: boolean;
  redirects: string[];
}

export interface SafeFetcher {
  /** Validasi URL dengan kebijakan yang sama dengan fetch (melempar TargetRejectedError). */
  validate(url: string): URL;
  fetch(url: string, init?: { method?: SafeMethod; headers?: Record<string, string> }): Promise<SafeResponse>;
  close(): Promise<void>;
}

const defaultResolver: Resolver = (host) => dnsLookup(host, { all: true, verbatim: true });

/**
 * HTTP client untuk mode pasif (ADR-0004): hanya GET/HEAD, anti-SSRF dengan IP yang dipin
 * (validasi terjadi di `lookup` yang sama yang dipakai koneksi), cek ulang setiap redirect,
 * batas ukuran & waktu, rate limit per domain.
 */
export function createSafeFetcher(opts: SafeFetcherOptions = {}): SafeFetcher {
  if ((opts.allowAddressForTests || opts.allowPortForTests) && process.env["NODE_ENV"] === "production") {
    throw new Error("allowAddressForTests/allowPortForTests tidak boleh dipakai di produksi");
  }
  const resolver = opts.resolver ?? defaultResolver;
  const limiter = opts.rateLimiter ?? new DomainRateLimiter(1000);
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const maxBytes = opts.maxBytes ?? 5_000_000;
  const maxRedirects = opts.maxRedirects ?? 5;
  const allowedIp = (ip: string) => opts.allowAddressForTests?.(ip) === true || !isBlockedAddress(ip);

  const validate = (raw: string): URL => {
    const u = new URL(raw);
    if (opts.allowPortForTests !== undefined && u.port === String(opts.allowPortForTests)) {
      const probe = new URL(u);
      probe.port = "";
      validateTargetUrl(probe.toString());
      u.hash = "";
      return u;
    }
    return validateTargetUrl(raw);
  };

  const agent = new Agent({
    connect: {
      ...HAPPY_EYEBALLS,
      lookup: (hostname: string, options: { all?: boolean }, cb: (...args: unknown[]) => void) => {
        resolver(hostname)
          .then((addrs) => {
            if (addrs.length === 0) throw new TargetRejectedError(`host ${hostname} tidak bisa di-resolve`);
            const bad = addrs.find((a) => !allowedIp(a.address));
            if (bad) throw new TargetRejectedError(`host ${hostname} mengarah ke alamat internal`);
            const first = addrs[0] as LookupAddress;
            if (options.all) cb(null, addrs);
            else cb(null, first.address, first.family);
          })
          .catch((err: unknown) => cb(err));
      },
    } as never,
  });

  async function once(url: URL, method: SafeMethod, headers: Record<string, string>, signal: AbortSignal) {
    await limiter.acquire(url.hostname);
    const res = await request(url, {
      method,
      dispatcher: agent,
      signal,
      headers: { ...headers, "user-agent": opts.userAgent ?? DEFAULT_USER_AGENT, "accept-encoding": "identity" },
    });
    const outHeaders: Record<string, string> = {};
    const rawCookies = res.headers["set-cookie"];
    const setCookies = rawCookies === undefined ? [] : Array.isArray(rawCookies) ? rawCookies : [rawCookies];
    for (const [k, v] of Object.entries(res.headers)) {
      if (v !== undefined) outHeaders[k.toLowerCase()] = Array.isArray(v) ? v.join(", ") : String(v);
    }
    let body: Buffer | undefined;
    let truncated = false;
    if (method === "HEAD" || REDIRECT_STATUS.has(res.statusCode)) {
      await res.body.dump();
    } else {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of res.body) {
        const buf = chunk as Buffer;
        if (size + buf.length > maxBytes) {
          chunks.push(buf.subarray(0, maxBytes - size));
          size = maxBytes;
          truncated = true;
          res.body.destroy();
          break;
        }
        chunks.push(buf);
        size += buf.length;
      }
      body = Buffer.concat(chunks, size);
    }
    return { status: res.statusCode, headers: outHeaders, body, setCookies, truncated };
  }

  return {
    validate,
    async fetch(raw, init = {}) {
      const method = init.method ?? "GET";
      if (method !== "GET" && method !== "HEAD") throw new TypeError("mode pasif hanya mengizinkan GET/HEAD");
      const signal = AbortSignal.timeout(timeoutMs);
      let url = validate(raw);
      let headers = Object.fromEntries(
        Object.entries(init.headers ?? {}).filter(([k]) => !["host", "user-agent"].includes(k.toLowerCase())),
      );
      const redirects: string[] = [];
      for (;;) {
        let res;
        try {
          res = await once(url, method, headers, signal);
        } catch (err) {
          const cause = err instanceof Error ? (err.cause ?? err) : err;
          if (isTargetRejected(cause)) throw cause;
          throw err;
        }
        const location = res.headers["location"];
        if (!REDIRECT_STATUS.has(res.status) || !location) {
          return { url: url.toString(), ...res, redirects };
        }
        if (redirects.length >= maxRedirects) throw new Error(`terlalu banyak redirect (> ${maxRedirects})`);
        redirects.push(url.toString());
        const next = validate(new URL(location, url).toString());
        if (next.origin !== url.origin) {
          headers = Object.fromEntries(Object.entries(headers).filter(([k]) => !SECRET_HEADERS.has(k.toLowerCase())));
        }
        url = next;
      }
    },
    close: () => agent.close(),
  };
}
