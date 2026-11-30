import type { Finding } from "@vibeguard/core";
import type { RawFinding } from "@vibeguard/scanner";
import { finding } from "../meta.js";
import type { WebRule } from "../types.js";
import { decodeJwtPayload, JWT_RE, shannonEntropy, sources } from "../util.js";

export interface SecretPattern {
  name: string;
  re: RegExp;
  ruleId: "VG-SEC-001" | "VG-AI-002";
  severity: Finding["severity"];
}

/**
 * Pola secret yang pasti rahasia (RULE_CATALOG VG-SEC-001 / VG-AI-002). Key yang memang publik
 * (Supabase anon/publishable, Firebase apiKey, Stripe pk_, Midtrans client key) tidak ada di sini.
 * Format DeepSeek/DOKU belum dicek ke dokumentasi resmi, jadi belum dimasukkan.
 */
export const SECRET_PATTERNS: SecretPattern[] = [
  { name: "Stripe secret key", re: /\b(?:sk|rk)_live_[0-9A-Za-z]{24,}\b/g, ruleId: "VG-SEC-001", severity: "critical" },
  { name: "Midtrans server key", re: /\b(?:SB-)?Mid-server-[0-9A-Za-z_-]{20,}\b/g, ruleId: "VG-SEC-001", severity: "critical" },
  { name: "Xendit secret key (production)", re: /\bxnd_production_[0-9A-Za-z]{40,}\b/g, ruleId: "VG-SEC-001", severity: "critical" },
  { name: "Xendit secret key (development)", re: /\bxnd_development_[0-9A-Za-z]{40,}\b/g, ruleId: "VG-SEC-001", severity: "high" },
  { name: "AWS access key", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, ruleId: "VG-SEC-001", severity: "critical" },
  { name: "Private key", re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g, ruleId: "VG-SEC-001", severity: "critical" },
  { name: "GitHub token", re: /\b(?:ghp|gho|ghs|ghu)_[0-9A-Za-z]{36}\b|\bgithub_pat_[0-9A-Za-z_]{60,}\b/g, ruleId: "VG-SEC-001", severity: "critical" },
  { name: "Resend API key", re: /\bre_[0-9A-Za-z]{8}_[0-9A-Za-z]{20,}\b/g, ruleId: "VG-SEC-001", severity: "high" },
  { name: "Anthropic API key", re: /\bsk-ant-(?:api|admin)\d{2}-[0-9A-Za-z_-]{80,}\b/g, ruleId: "VG-AI-002", severity: "critical" },
  { name: "OpenAI API key", re: /\bsk-(?:proj|svcacct|admin)-[0-9A-Za-z_-]{40,}\b|\bsk-[0-9A-Za-z]{20}T3BlbkFJ[0-9A-Za-z]{20}\b/g, ruleId: "VG-AI-002", severity: "critical" },
];

const PLACEHOLDER = /(x{6,}|your[_-]?(api[_-]?)?key|example|dummy|placeholder|changeme|<[^>]*>|\*{4,}|0{10,})/i;

export function looksReal(value: string): boolean {
  if (PLACEHOLDER.test(value)) return false;
  const body = value.replace(/^[a-z]+[_-](live|production|development|proj|ant-api\d{2})?[_-]?/i, "");
  return shannonEntropy(body) >= 3.0;
}

export const secretsRule: WebRule = {
  id: "VG-SEC-001",
  async run({ page }) {
    const out: RawFinding[] = [];
    for (const src of sources(page)) {
      for (const p of SECRET_PATTERNS) {
        for (const m of src.content.matchAll(p.re)) {
          const value = m[0];
          if (!value.startsWith("-----BEGIN") && !looksReal(value)) continue;
          out.push(
            finding(p.ruleId, {
              severity: p.severity,
              location: { url: src.url },
              secret: value,
              title: `${p.name} ada di JavaScript yang dikirim ke browser`,
            }),
          );
        }
      }
    }
    return out;
  },
};

/** VG-SUPA-005: JWT ber-role service_role (atau kunci sb_secret_) di kode klien. */
export const supabaseServiceRoleRule: WebRule = {
  id: "VG-SUPA-005",
  async run({ page }) {
    const out: RawFinding[] = [];
    for (const src of sources(page)) {
      for (const m of src.content.matchAll(JWT_RE)) {
        if (decodeJwtPayload(m[0])?.["role"] === "service_role") {
          out.push(finding("VG-SUPA-005", { severity: "critical", location: { url: src.url }, secret: m[0] }));
        }
      }
      for (const m of src.content.matchAll(/\bsb_secret_[0-9A-Za-z_-]{20,}\b/g)) {
        out.push(finding("VG-SUPA-005", { severity: "critical", location: { url: src.url }, secret: m[0] }));
      }
    }
    return out;
  },
};
