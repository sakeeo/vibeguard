import type { Finding } from "@vibeguard/core";
import type { Db } from "@vibeguard/db";
import { networkFetch } from "@vibeguard/net";
import { RULE_META } from "@vibeguard/rules";

export interface Explanation {
  lay: string;
  technical: string;
  generatedBy: "template" | "llm";
}

export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

const SEVERITY_TEXT: Record<Finding["severity"], string> = {
  critical: "Kritis: bisa langsung disalahgunakan dan berdampak ke data atau uang pengguna.",
  high: "Tinggi: berisiko besar, sebaiknya diperbaiki sebelum aplikasi dipromosikan.",
  medium: "Sedang: memudahkan serangan lain atau membuka informasi yang tidak perlu.",
  low: "Rendah: praktik keamanan yang belum lengkap.",
  info: "Info: catatan tanpa dampak langsung.",
};

/** Penjelasan bawaan dari Rule Catalog — selalu tersedia, tanpa jaringan. */
export function templateExplanation(f: Finding): Explanation {
  return {
    lay: `${f.title}. ${SEVERITY_TEXT[f.severity]} ${f.remediation.summary}`,
    technical: `${f.ruleId} · ${f.owasp.join(", ")} · ${f.cwe.join(", ")}${f.evidence ? ` · Bukti: ${f.evidence}` : ""}`,
    generatedBy: "template",
  };
}

/** Data yang BOLEH dikirim ke LLM: hanya informasi aturan generik (ADR-0006/0016). */
export function llmPayload(f: Finding) {
  const meta = RULE_META[f.ruleId];
  return {
    ruleId: f.ruleId,
    title: meta?.title ?? f.ruleId,
    severity: f.severity,
    owasp: f.owasp,
    cwe: f.cwe,
    remediation: meta?.remediation.summary ?? "",
  };
}

export function llmConfigFromEnv(env: NodeJS.ProcessEnv = process.env): LlmConfig | undefined {
  const baseUrl = env["LLM_BASE_URL"]?.trim();
  const apiKey = env["LLM_API_KEY"]?.trim();
  const model = env["LLM_MODEL"]?.trim();
  return baseUrl && apiKey && model ? { baseUrl: baseUrl.replace(/\/$/, ""), apiKey, model } : undefined;
}

/**
 * Penjelasan awam untuk satu temuan. LLM opsional: tanpa konfigurasi atau bila gagal → template.
 * Hasil LLM di-cache per (aturan, keparahan) di tabel settings. Keputusan temuan tidak berubah (NFR-01).
 */
export async function explainFinding(
  f: Finding,
  opts: { db?: Db; llm?: LlmConfig | undefined; fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<Explanation> {
  const base = templateExplanation(f);
  if (!opts.llm) return base;
  const cacheKey = `explain:${f.ruleId}:${f.severity}`;
  const cached = opts.db?.prepare("select value from settings where key = ?").get(cacheKey) as { value: string } | undefined;
  if (cached) return { ...base, lay: JSON.parse(cached.value) as string, generatedBy: "llm" };
  try {
    const res = await (opts.fetchImpl ?? networkFetch)(`${opts.llm.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${opts.llm.apiKey}` },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000),
      body: JSON.stringify({
        model: opts.llm.model,
        temperature: 0.2,
        max_tokens: 300,
        messages: [
          {
            role: "system",
            content:
              "Kamu menjelaskan temuan keamanan kepada pembuat aplikasi non-teknis dalam Bahasa Indonesia sehari-hari. Maksimal 3 kalimat: apa risikonya dan kenapa penting. Jangan mengubah tingkat keparahan, jangan menambah temuan, jangan memberi perintah di luar perbaikan.",
          },
          { role: "user", content: JSON.stringify(llmPayload(f)) },
        ],
      }),
    });
    if (!res.ok) return base;
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) return base;
    const lay = text.slice(0, 1_200);
    opts.db?.prepare("insert into settings (key, value) values (?, ?) on conflict(key) do update set value = excluded.value").run(cacheKey, JSON.stringify(lay));
    return { ...base, lay, generatedBy: "llm" };
  } catch {
    return base;
  }
}
