import { randomBytes } from "node:crypto";
import type { RawFinding } from "@vibeguard/scanner";
import { finding } from "../meta.js";
import type { WebRule } from "../types.js";
import { originOf, sources, unique } from "../util.js";

/** VG-HDR-001: satu temuan per host berisi daftar header yang hilang (RULE_CATALOG). */
export const securityHeadersRule: WebRule = {
  id: "VG-HDR-001",
  async run({ page }) {
    const h = page.headers;
    const csp = h["content-security-policy"] ?? "";
    const metaCsp = /<meta[^>]+http-equiv=["']content-security-policy["']/i.test(page.html);
    const missing: string[] = [];
    if (!csp && !metaCsp) missing.push("Content-Security-Policy");
    if (page.finalUrl.startsWith("https:")) {
      const maxAge = Number(/max-age=(\d+)/i.exec(h["strict-transport-security"] ?? "")?.[1] ?? 0);
      if (maxAge < 15_552_000) missing.push("Strict-Transport-Security (≥ 180 hari)");
    }
    if ((h["x-content-type-options"] ?? "").toLowerCase() !== "nosniff") missing.push("X-Content-Type-Options: nosniff");
    if (!/^(deny|sameorigin)$/i.test(h["x-frame-options"] ?? "") && !/frame-ancestors/i.test(csp)) missing.push("X-Frame-Options / frame-ancestors");
    if (missing.length === 0) return [];
    return [finding("VG-HDR-001", { severity: "low", location: { url: originOf(page.finalUrl) + "/" }, evidence: `Hilang: ${missing.join(", ")}` })];
  },
};

const PROBE_ORIGIN = "https://vibeguard-probe.invalid";

/** VG-HDR-002: origin asing dipantulkan + Allow-Credentials true (pada dokumen dan maks 3 endpoint /api/ dari bundle). */
export const corsRule: WebRule = {
  id: "VG-HDR-002",
  async run({ page, fetch }) {
    const origin = originOf(page.finalUrl);
    const apiPaths = unique(
      sources(page).flatMap((s) => [...s.content.matchAll(/["'`](\/api\/[A-Za-z0-9_\-/]{1,80})["'`]/g)].map((m) => m[1] as string)),
    ).slice(0, 3);
    const out: RawFinding[] = [];
    for (const url of [page.finalUrl, ...apiPaths.map((p) => origin + p)]) {
      const res = await fetch(url, { headers: { origin: PROBE_ORIGIN } }).catch(() => undefined);
      if (!res) continue;
      const acao = res.headers["access-control-allow-origin"];
      const creds = (res.headers["access-control-allow-credentials"] ?? "").toLowerCase() === "true";
      if (acao === PROBE_ORIGIN && creds) {
        out.push(finding("VG-HDR-002", { severity: "high", location: { url }, evidence: "Origin asing dipantulkan dengan Access-Control-Allow-Credentials: true" }));
      }
    }
    return out;
  },
};

/** undefined = bukan JSON source map; true/false = ada/tidaknya sourcesContent berisi kode. */
function sourceMapHasSources(body: Buffer): boolean | undefined {
  try {
    const json = JSON.parse(body.toString("utf8")) as { sourcesContent?: unknown[]; mappings?: unknown };
    if (json.mappings === undefined) return undefined;
    return Array.isArray(json.sourcesContent) && json.sourcesContent.some((c) => typeof c === "string" && c.length > 0);
  } catch {
    return undefined;
  }
}

/** VG-HDR-003: source map bisa diunduh; berisi sourcesContent → Sedang, tanpa → Info. */
export const sourceMapRule: WebRule = {
  id: "VG-HDR-003",
  async run({ page, fetch }) {
    const out: RawFinding[] = [];
    const maps = unique(
      page.scripts.flatMap((s) => {
        if (!s.url) return [];
        const m = /\/\/[#@] sourceMappingURL=(\S+)\s*$/m.exec(s.content);
        if (!m?.[1] || m[1].startsWith("data:")) return [];
        try {
          return [new URL(m[1], s.url).toString()];
        } catch {
          return [];
        }
      }),
    ).slice(0, 5);
    for (const url of maps) {
      const res = await fetch(url).catch(() => undefined);
      if (res?.status !== 200 || !res.body) continue;
      const hasSources = sourceMapHasSources(res.body);
      if (hasSources === undefined) continue; // bukan source map (mis. SPA mengembalikan index.html)
      out.push(
        finding("VG-HDR-003", {
          severity: hasSources ? "medium" : "info",
          location: { url },
          evidence: hasSources ? "Source map berisi sourcesContent (kode asli)" : "Source map terbit tanpa sourcesContent",
        }),
      );
    }
    return out;
  },
};

const SESSION_COOKIE = /^(sb-|__session|session|sess|sid$|connect\.sid|token|auth|jwt|access_token|refresh_token|next-auth)/i;

/** VG-HDR-004: cookie bernama sesi tanpa Secure (di HTTPS) atau HttpOnly. */
export const cookieFlagsRule: WebRule = {
  id: "VG-HDR-004",
  async run({ page }) {
    const https = page.finalUrl.startsWith("https:");
    return page.cookies
      .filter((c) => SESSION_COOKIE.test(c.name))
      .flatMap((c) => {
        const missing = [...(!c.httpOnly ? ["HttpOnly"] : []), ...(https && !c.secure ? ["Secure"] : [])];
        return missing.length === 0
          ? []
          : [finding("VG-HDR-004", { severity: "medium", location: { url: originOf(page.finalUrl) + "/", component: `cookie:${c.name}` }, evidence: `Cookie ${c.name} tanpa ${missing.join(" & ")}` })];
      });
  },
};

/** VG-SEC-003: file sensitif terbit. Butuh struktur isi yang cocok (SPA yang membalas 200 index.html tidak dihitung). */
export const sensitiveFilesRule: WebRule = {
  id: "VG-SEC-003",
  async run({ page, fetch }) {
    const origin = originOf(page.finalUrl);
    const probes: { path: string; match: (body: string) => string | undefined }[] = [
      {
        path: "/.env",
        match: (b) => {
          const keys = [...b.matchAll(/^\s*(?:export\s+)?([A-Z][A-Z0-9_]{1,63})\s*=/gm)].map((m) => m[1] as string);
          return keys.length >= 2 ? `.env terbuka berisi ${keys.length} variabel (mis. ${keys.slice(0, 3).join(", ")}); nilai tidak disimpan` : undefined;
        },
      },
      { path: "/.git/config", match: (b) => (/^\[core\]/m.test(b) ? "Repositori .git terbuka (riwayat & kode bisa diunduh)" : undefined) },
    ];
    const out: RawFinding[] = [];
    for (const p of probes) {
      const res = await fetch(origin + p.path).catch(() => undefined);
      if (res?.status !== 200 || !res.body) continue;
      const body = res.body.toString("utf8");
      if (/^\s*</.test(body) || /text\/html/i.test(res.headers["content-type"] ?? "")) continue;
      const evidence = p.match(body);
      if (evidence) out.push(finding("VG-SEC-003", { severity: "critical", location: { url: origin + p.path }, evidence }));
    }
    return out;
  },
};

const STACK_PATTERNS: [string, RegExp][] = [
  ["stack trace Node.js", /\bat [\w$.<>]+ \((?:\/|[A-Za-z]:\\)[^)]+:\d+:\d+\)/],
  ["traceback Python", /Traceback \(most recent call last\)/],
  ["path node_modules", /(?:\/var\/task|\/app|\/usr\/src\/app)\/node_modules\//],
  ["error Prisma", /PrismaClient(?:Known|Unknown)RequestError/],
  ["properti stack di JSON", /"stack"\s*:\s*"[^"]*\bat /],
];

/** VG-ERR-001: minta path acak yang tidak ada; respons tidak boleh berisi stack trace. */
export const stackTraceRule: WebRule = {
  id: "VG-ERR-001",
  async run({ page, fetch }) {
    const origin = originOf(page.finalUrl);
    const token = randomBytes(6).toString("hex");
    const out: RawFinding[] = [];
    for (const path of [`/vibeguard-404-${token}`, `/api/vibeguard-404-${token}`]) {
      const res = await fetch(origin + path).catch(() => undefined);
      const body = res?.body?.toString("utf8") ?? "";
      const hit = STACK_PATTERNS.find(([, re]) => re.test(body));
      if (hit) {
        out.push(finding("VG-ERR-001", { severity: "medium", location: { url: origin + path.replace(token, "<acak>") }, evidence: `Respons error berisi ${hit[0]} (isi tidak disimpan)` }));
        break;
      }
    }
    return out;
  },
};

/** VG-AI-003 (experimental → confidence tentative): string instruksi panjang untuk LLM di bundle frontend. */
export const systemPromptRule: WebRule = {
  id: "VG-AI-003",
  async run({ page }) {
    const out: RawFinding[] = [];
    for (const s of page.scripts) {
      const re = /(?:role\s*:\s*["'`]system["'`]\s*,\s*content\s*:|system(?:Prompt)?\s*:)\s*["'`]([^"'`]{200,})["'`]/g;
      for (const m of s.content.matchAll(re)) {
        if (!/\b(you are|kamu adalah|anda adalah|act as|your task)\b/i.test(m[1] ?? "")) continue;
        out.push(
          finding("VG-AI-003", {
            severity: "medium",
            confidence: "tentative",
            location: { url: s.url ?? page.finalUrl },
            evidence: `System prompt ${m[1]?.length ?? 0} karakter ditemukan (isi tidak disimpan)`,
          }),
        );
        break;
      }
    }
    return out;
  },
};
