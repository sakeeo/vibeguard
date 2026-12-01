import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCookieFlags, type CollectedPage } from "@vibeguard/collector";
import type { SafeResponse } from "@vibeguard/net";
import type { RawFinding } from "@vibeguard/scanner";
import type { RuleFetch, WebRule } from "./types.js";

/** Format fixture korpus (corpus/<nama>/fixture.json). Secret ditulis sebagai {{PLACEHOLDER}}. */
export interface Fixture {
  name: string;
  description: string;
  page: {
    url: string;
    status: number;
    headers: Record<string, string>;
    html: string;
    scripts: { url: string | null; content: string }[];
    setCookies: string[];
  };
  network: Record<string, { status: number; headers?: Record<string, string>; body?: string }>;
  expect: { present: { ruleId: string; severity?: string }[]; absent: string[] };
}

export function loadFixtures(dir: string): Fixture[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith("_"))
    .map((d) => ({ name: d.name, ...(JSON.parse(readFileSync(join(dir, d.name, "fixture.json"), "utf8")) as Omit<Fixture, "name">) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

const ALNUM = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const rand = (n: number, alphabet = ALNUM) => Array.from(randomBytes(n), (b) => alphabet[b % alphabet.length]).join("");
const b64url = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (payload: object) => `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url(payload)}.${rand(43)}`;

/** Ganti placeholder dengan nilai acak saat runtime: tidak ada secret (dummy) di repo. */
export function materialize(text: string): string {
  return text
    .replace(/\{\{STRIPE_SECRET\}\}/g, () => ["sk", "live", rand(32)].join("_"))
    .replace(/\{\{STRIPE_PLACEHOLDER\}\}/g, () => ["sk", "live", "x".repeat(28)].join("_"))
    .replace(/\{\{OPENAI_KEY\}\}/g, () => `sk-proj-${rand(64)}`)
    .replace(/\{\{AWS_KEY\}\}/g, () => `AKIA${rand(16, "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567")}`)
    .replace(/\{\{ANON_JWT:([a-z0-9]+)\}\}/g, (_m, ref: string) => jwt({ iss: "supabase", ref, role: "anon" }))
    .replace(/\{\{AUTH_JWT:([a-z0-9]+)\}\}/g, (_m, ref: string) => jwt({ iss: "supabase", ref, role: "authenticated" }))
    .replace(/\{\{MIDTRANS_SERVER\}\}/g, () => `Mid-server-${rand(28)}`)
    .replace(/\{\{XENDIT_PROD\}\}/g, () => ["xnd", "production", rand(48)].join("_"))
    .replace(/\{\{ANTHROPIC_KEY\}\}/g, () => `sk-ant-api03-${rand(90)}`)
    .replace(/\{\{SB_SECRET\}\}/g, () => ["sb", "secret", rand(32)].join("_"))
    .replace(/\{\{SB_PUBLISHABLE\}\}/g, () => ["sb", "publishable", rand(32)].join("_"))
    .replace(/\{\{SERVICE_ROLE_JWT:([a-z0-9]+)\}\}/g, (_m, ref: string) => jwt({ iss: "supabase", ref, role: "service_role" }))
    .replace(/\{\{JWT:([a-z0-9]+)\}\}/g, (_m, ref: string) => jwt({ iss: "corpus", ref, role: "anon" }));
}

export function fixturePage(f: Fixture): CollectedPage {
  return {
    url: f.page.url,
    finalUrl: f.page.url,
    status: f.page.status,
    headers: f.page.headers,
    html: materialize(f.page.html),
    scripts: f.page.scripts.map((s) => ({ url: s.url, content: materialize(s.content) })),
    cookies: parseCookieFlags(f.page.setCookies),
    blocked: [],
    truncated: false,
  };
}

/** Jaringan tiruan dari fixture; request lain → 404. Mencatat semua request untuk uji etika. */
export function fixtureFetch(f: Fixture, log: { method: string; url: string }[]): RuleFetch {
  const entries = Object.entries(f.network);
  return async (url, init = {}) => {
    const method = init.method ?? "GET";
    log.push({ method, url });
    const key = `${method} ${url}`;
    const hit = f.network[key] ?? entries.find(([k]) => k.startsWith("re:") && new RegExp(k.slice(3)).test(key))?.[1];
    const res: SafeResponse = {
      url,
      status: hit?.status ?? 404,
      headers: Object.fromEntries(Object.entries(hit?.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])),
      body: method === "HEAD" ? undefined : Buffer.from(hit?.body ?? ""),
      setCookies: [],
      truncated: false,
      redirects: [],
    };
    return res;
  };
}

export interface FixtureResult {
  name: string;
  findings: RawFinding[];
  missing: string[];
  unexpected: { ruleId: string; severity: string; blocking: boolean }[];
  ethics: string[];
}

export async function runFixture(f: Fixture, rules: WebRule[]): Promise<FixtureResult> {
  const log: { method: string; url: string }[] = [];
  const ctx = { page: fixturePage(f), fetch: fixtureFetch(f, log) };
  const findings = (await Promise.all(rules.map((r) => r.run(ctx)))).flat();

  const missing = f.expect.present
    .filter((p) => !findings.some((x) => x.ruleId === p.ruleId && (!p.severity || x.severity === p.severity)))
    .map((p) => `${p.ruleId}${p.severity ? `(${p.severity})` : ""}`);
  const expected = new Set(f.expect.present.map((p) => p.ruleId));
  const absent = new Set(f.expect.absent);
  const unexpected = findings
    .filter((x) => !expected.has(x.ruleId))
    .map((x) => ({ ruleId: x.ruleId, severity: x.severity, blocking: absent.has(x.ruleId) || x.severity === "critical" || x.severity === "high" }));

  // Uji etika (rencana 3.8): hanya GET/HEAD, dan isi respons target tidak masuk ke temuan.
  const ethics: string[] = [];
  for (const r of log) if (r.method !== "GET" && r.method !== "HEAD") ethics.push(`request ${r.method} ${r.url}`);
  const serialized = JSON.stringify(findings.map(({ secret: _s, ...rest }) => rest));
  for (const res of Object.values(f.network)) {
    const values = [res.body ?? "", ...[...(res.body ?? "").matchAll(/=([^\s"]{6,})/g)].map((m) => m[1] ?? "")];
    for (const v of values) if (v.length >= 6 && serialized.includes(v)) ethics.push(`isi respons target masuk ke temuan: "${v.slice(0, 30)}"`);
  }
  return { name: f.name, findings, missing, unexpected, ethics };
}

export interface RuleMetrics {
  ruleId: string;
  tp: number;
  fn: number;
  fp: number;
  precision: number;
  /** FP Kritis/Tinggi dibanding semua temuan Kritis/Tinggi aturan ini (NFR-03). */
  fpRateHigh: number;
}

export function metrics(results: FixtureResult[], fixtures: Fixture[]): RuleMetrics[] {
  const ids = new Set<string>();
  for (const f of fixtures) for (const p of f.expect.present) ids.add(p.ruleId);
  for (const r of results) for (const x of r.findings) ids.add(x.ruleId);
  return [...ids].sort().map((ruleId) => {
    let tp = 0, fn = 0, fp = 0, highTotal = 0, highFp = 0;
    for (const r of results) {
      const f = fixtures.find((x) => x.name === r.name) as Fixture;
      const wanted = f.expect.present.some((p) => p.ruleId === ruleId);
      const got = r.findings.filter((x) => x.ruleId === ruleId);
      const high = got.filter((x) => x.severity === "critical" || x.severity === "high").length;
      highTotal += high;
      if (wanted && got.length > 0) tp += 1;
      if (wanted && got.length === 0) fn += 1;
      if (!wanted && got.length > 0) {
        fp += 1;
        highFp += high;
      }
    }
    return { ruleId, tp, fn, fp, precision: tp + fp === 0 ? 1 : tp / (tp + fp), fpRateHigh: highTotal === 0 ? 0 : highFp / highTotal };
  });
}
