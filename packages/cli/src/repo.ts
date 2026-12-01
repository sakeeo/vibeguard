import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { computeScore, rankFindings, type Finding, type ScanResult } from "@vibeguard/core";
import { homedir } from "node:os";
import { createVulnEnricher, decodeJwtPayload, finding, JWT_RE, looksReal, RULE_META, SECRET_PATTERNS } from "@vibeguard/rules";
import { normalizeFindings, type MarkStatus, type RawFinding, type ToolRun } from "@vibeguard/scanner";
import { LOCKFILES, osvSeverity, parseLockfile, queryOsv } from "./lockfiles.js";

export interface RepoScanOptions {
  offline?: boolean;
  fetchImpl?: typeof fetch;
  maxFileBytes?: number;
}

export interface RepoScanResult {
  target: string;
  findings: Finding[];
  runs: ToolRun[];
  partial: boolean;
  score: ReturnType<typeof computeScore>;
  counts: ScanResult["counts"];
}

const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", ".next", "out", "coverage", "vendor", ".vercel", ".turbo", ".svelte-kit", ".nuxt", ".output", ".cache"]);
const TEXT_EXT = /\.(m?[jt]sx?|cjs|json|ya?ml|toml|env|ini|cfg|conf|vue|svelte|astro|html?|py|rb|go|php|java|kt|swift|sql|sh|txt|md|properties|tf)$|(^|\/)\.env[^/]*$|(^|\/)Dockerfile$/i;

/** Daftar file teks proyek (relatif, '/'), menghormati .gitignore bila ini repo git. */
export function listFiles(root: string): string[] {
  try {
    const out = execFileSync("git", ["-C", root, "ls-files", "-co", "--exclude-standard", "-z"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 });
    return out.split("\0").filter((f) => f && TEXT_EXT.test(f) && !f.split("/").some((p) => SKIP_DIRS.has(p)));
  } catch {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (e.isDirectory()) {
          if (!SKIP_DIRS.has(e.name)) walk(join(dir, e.name));
        } else if (e.isFile()) {
          const rel = relative(root, join(dir, e.name)).split(sep).join("/");
          if (TEXT_EXT.test(rel)) files.push(rel);
        }
      }
    };
    walk(root);
    return files.sort();
  }
}

const lineOf = (text: string, index: number) => text.slice(0, index).split("\n").length;
const isTestFile = (f: string) => /(\.(test|spec)\.[cm]?[jt]sx?$)|(^|\/)(__tests__|__mocks__|fixtures?)\//.test(f);
const isExampleFile = (f: string) => /(\.example|\.sample|\.template)$|\.env\.(example|sample|template)$/i.test(f);
const isServerFile = (f: string) => /(^|\/)(app\/.*\/route\.[cm]?[jt]s|pages\/api\/|api\/|server\/|functions\/|supabase\/functions\/)/.test(f) || /(^|\/)(server|route)\.[cm]?[jt]s$/.test(f);
const isClientFile = (f: string, text: string) =>
  /^\s*["']use client["']/.test(text) ||
  (/(^|\/)(components|hooks|public)\//.test(f) && !isServerFile(f)) ||
  /(^|\/)app\/.*\/page\.[jt]sx?$/.test(f) ||
  (/(^|\/)pages\//.test(f) && !/(^|\/)pages\/api\//.test(f)) ||
  /\.(vue|svelte|html?)$/.test(f);
const WRITE_OP = /\.(update|insert|upsert)\s*\(|prisma\.\w+\.(update|create|upsert)\s*\(|\bUPDATE\s+["`\w]+\s+SET\b/i;

function secretFindings(file: string, text: string): RawFinding[] {
  if (isTestFile(file) || isExampleFile(file)) return [];
  const out: RawFinding[] = [];
  for (const p of SECRET_PATTERNS) {
    for (const m of text.matchAll(p.re)) {
      if (!m[0].startsWith("-----BEGIN") && !looksReal(m[0])) continue;
      out.push(finding("VG-SEC-002", { severity: p.severity === "critical" ? "critical" : "high", location: { file, line: lineOf(text, m.index ?? 0) }, secret: m[0], title: `${p.name} tersimpan di repo` }));
    }
  }
  const client = isClientFile(file, text);
  for (const m of text.matchAll(JWT_RE)) {
    if (decodeJwtPayload(m[0])?.["role"] !== "service_role") continue;
    out.push(
      client
        ? finding("VG-SUPA-005", { severity: "critical", location: { file, line: lineOf(text, m.index ?? 0) }, secret: m[0] })
        : finding("VG-SEC-002", { severity: "critical", location: { file, line: lineOf(text, m.index ?? 0) }, secret: m[0], title: "Kunci service_role Supabase tersimpan di repo" }),
    );
  }
  return out;
}

const PROVIDERS: { name: string; detect: (t: string) => boolean; verified: (t: string) => boolean }[] = [
  {
    name: "Midtrans",
    detect: (t) => /transaction_status/.test(t) && /(order_id|gross_amount)/.test(t),
    verified: (t) => (/signature_key/.test(t) && /sha512/i.test(t)) || /\.notification\s*\(/.test(t) || /transaction\.status\s*\(/.test(t),
  },
  {
    name: "Xendit",
    detect: (t) => /x-callback-token|xendit/i.test(t) && /external_id/.test(t),
    verified: (t) => /x-callback-token/i.test(t) && /(process\.env|env\.)[\w.]*(callback|webhook|xendit)/i.test(t),
  },
  {
    name: "DOKU",
    detect: (t) => /invoice_number/.test(t) && /doku/i.test(t),
    // Format resmi DOKU (non-SNAP): Signature: HMACSHA256=<base64 HMAC-SHA256 dari Client-Id, Request-Id,
    // Request-Timestamp, Request-Target, Digest> (developers.doku.com, dicek 1 Des 2026).
    verified: (t) => (/createHmac\(\s*["']sha256/i.test(t) && /signature/i.test(t)) || /HMACSHA256=/.test(t),
  },
];
const GENERIC_VERIFY = /timingSafeEqual|verify(Webhook|Signature|Doku|Midtrans|Xendit)\w*\s*\(|validate(Signature|Webhook)\w*\s*\(/;

function paymentFindings(file: string, text: string): RawFinding[] {
  if (isTestFile(file)) return [];
  const out: RawFinding[] = [];
  if (isServerFile(file) && WRITE_OP.test(text)) {
    for (const p of PROVIDERS) {
      if (!p.detect(text) || p.verified(text) || GENERIC_VERIFY.test(text)) continue;
      const idx = text.search(WRITE_OP);
      out.push(finding("VG-PAY-001", { severity: "critical", confidence: "tentative", location: { file, line: lineOf(text, idx) }, evidence: `${p.name}: handler mengubah data tanpa verifikasi tanda tangan di file ini`, title: `Webhook ${p.name} tanpa validasi tanda tangan` }));
    }
  }
  const fromClient = /(searchParams|req\.query|query)\b[\s\S]{0,200}?\bstatus\b[\s\S]{0,40}?(===?|==)\s*["'](success|paid|settlement|lunas|capture|berhasil)["']/i;
  if (!isServerFile(file) || /(^|\/)(success|sukses|finish|callback|return)[^/]*\//i.test(file)) {
    const m = fromClient.exec(text);
    if (m && WRITE_OP.test(text)) {
      out.push(finding("VG-PAY-002", { severity: "critical", confidence: "tentative", location: { file, line: lineOf(text, m.index) }, evidence: "status lunas diambil dari parameter URL lalu mengubah data" }));
    }
  }
  return out;
}

const LLM_CALL = /from\s+["']openai["']|@anthropic-ai\/sdk|\b(streamText|generateText|streamObject|generateObject)\s*\(|api\.deepseek\.com|generativelanguage\.googleapis\.com|chat\.completions\.create|messages\.create\s*\(/;
const AUTH_CHECK = /auth\.getUser\s*\(|getServerSession\s*\(|\bauth\s*\(\s*\)|currentUser\s*\(|getAuth\s*\(|verifyIdToken\s*\(|jwt\.verify\s*\(|getToken\s*\(|requireUser\s*\(|getSession\s*\(/;
const RATE_LIMIT = /rate.?limit|ratelimit|rate-limiter/i;

function aiEndpointFindings(file: string, text: string, hasMiddleware: boolean): RawFinding[] {
  if (isTestFile(file) || !isServerFile(file) || !LLM_CALL.test(text)) return [];
  const noAuth = !AUTH_CHECK.test(text);
  const noLimit = !RATE_LIMIT.test(text);
  if (!noAuth && !noLimit) return [];
  return [
    finding("VG-AI-001", {
      severity: noAuth ? "high" : "medium",
      confidence: hasMiddleware ? "tentative" : "firm",
      location: { file, line: lineOf(text, text.search(LLM_CALL)) },
      evidence: [noAuth ? "tanpa pengecekan login" : "", noLimit ? "tanpa rate limit" : ""].filter(Boolean).join(" dan ") + (hasMiddleware ? " (cek middleware secara manual)" : ""),
    }),
  ];
}

async function dependencyFindings(root: string, files: string[], opts: RepoScanOptions): Promise<{ raws: RawFinding[]; run: ToolRun }> {
  const start = Date.now();
  const locks = files.filter((f) => LOCKFILES.some((l) => f === l || f.endsWith(`/${l}`)));
  if (opts.offline || locks.length === 0) {
    return { raws: [], run: { name: "osv", version: "api-v1", status: "skipped", durationMs: 0, ...(opts.offline ? { errorCode: "unavailable" as const } : {}) } };
  }
  try {
    const raws: RawFinding[] = [];
    for (const lock of locks) {
      const pkgs = parseLockfile(lock, readFileSync(join(root, lock), "utf8"));
      const vulns = await queryOsv(pkgs, opts.fetchImpl);
      for (const [key, list] of vulns) {
        const sev = list.map(osvSeverity).sort((a, b) => ["critical", "high", "medium", "low", "info"].indexOf(a) - ["critical", "high", "medium", "low", "info"].indexOf(b))[0] ?? "medium";
        const ids = [...new Set(list.flatMap((v) => [v.id, ...(v.aliases ?? [])]))];
        const fixed = list.flatMap((v) => v.affected?.flatMap((a) => a.ranges?.flatMap((r) => r.events?.map((e) => e.fixed).filter((x): x is string => !!x) ?? []) ?? []) ?? []);
        const cwe = [...new Set(list.flatMap((v) => v.database_specific?.cwe_ids ?? []).filter((c) => /^CWE-\d+$/.test(c)))];
        raws.push(
          finding("VG-DEP-002", {
            severity: sev,
            location: { file: lock, component: key },
            evidence: `${key}: ${list.length} celah (${ids.slice(0, 4).join(", ")})`,
            title: `${key} punya ${list.length} celah keamanan yang diketahui`,
            ...(cwe.length ? { cwe } : {}),
            vuln: { ids, ...(fixed[0] ? { fixedIn: fixed[0] } : {}) },
            remediation: { summary: `Perbarui ${key.split("@").slice(0, -1).join("@")}${fixed[0] ? ` ke ${fixed[0]} atau lebih baru` : " ke versi terbaru"}.` },
          }),
        );
      }
    }
    // FR-05: KEV → Kritis, EPSS ≥ 0,5 naik satu tingkat. Gagal mengambil data → keparahan dari OSV tetap.
    const cacheDir = join(process.env["VIBEGUARD_DATA_DIR"] || join(homedir(), ".vibeguard"), "cache");
    const enriched = await createVulnEnricher({ cacheDir, ...(opts.fetchImpl ? { fetchImpl: opts.fetchImpl } : {}) }).enrich(raws);
    return { raws: enriched, run: { name: "osv", version: "api-v1", status: "ok", durationMs: Date.now() - start } };
  } catch {
    return { raws: [], run: { name: "osv", version: "api-v1", status: "failed", durationMs: Date.now() - start, errorCode: "tool_error" } };
  }
}

/** Pindai folder proyek secara lokal (ADR-0008): kode tidak diunggah ke mana pun. */
export async function scanRepo(root: string, opts: RepoScanOptions = {}): Promise<RepoScanResult> {
  if (!existsSync(root) || !statSync(root).isDirectory()) throw new Error(`Folder tidak ditemukan: ${root}`);
  const maxBytes = opts.maxFileBytes ?? 1_000_000;
  const files = listFiles(root);
  const hasMiddleware = files.some((f) => /(^|\/)(src\/)?middleware\.[jt]s$/.test(f));
  const start = Date.now();
  const raws: RawFinding[] = [];
  for (const file of files) {
    const full = join(root, file);
    let text: string;
    try {
      if (statSync(full).size > maxBytes) continue;
      text = readFileSync(full, "utf8");
    } catch {
      continue;
    }
    if (text.includes("\u0000")) continue; // biner
    raws.push(...secretFindings(file, text), ...paymentFindings(file, text), ...aiEndpointFindings(file, text, hasMiddleware));
  }
  const engineRun: ToolRun = { name: "repo-rules", version: "1.0", status: "ok", durationMs: Date.now() - start };
  const dep = await dependencyFindings(root, files, opts);
  raws.push(...dep.raws);

  const marks = new Map<string, MarkStatus>();
  const ignore = join(root, ".vibeguardignore");
  if (existsSync(ignore)) {
    for (const line of readFileSync(ignore, "utf8").split("\n")) {
      const fp = line.trim().split(/\s+/)[0] ?? "";
      if (/^[a-f0-9]{64}$/.test(fp)) marks.set(fp, "not_an_issue");
    }
  }
  const { findings } = normalizeFindings(raws, { knownRules: new Set(Object.keys(RULE_META)), marks });
  const runs = [engineRun, dep.run];
  const partial = runs.some((r) => r.status === "failed");
  const score = computeScore(findings, { failedCategories: partial ? ["A03"] : [] });
  const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const f of findings) if ((f.status ?? "open") === "open") counts[f.severity] += 1;
  return { target: root, findings: rankFindings(findings), runs, partial, score, counts };
}
