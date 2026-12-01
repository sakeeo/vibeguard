import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Finding } from "@vibeguard/core";
import { networkFetch } from "@vibeguard/net";
import type { RawFinding } from "@vibeguard/scanner";

export const KEV_URL = "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json";
export const EPSS_URL = "https://api.first.org/data/v1/epss";
const ORDER: Finding["severity"][] = ["info", "low", "medium", "high", "critical"];
const DEP_RULES = new Set(["VG-DEP-001", "VG-DEP-002"]);

const cves = (f: RawFinding) => (f.vuln?.ids ?? []).filter((id) => /^CVE-\d{4}-\d{4,}$/.test(id));

/**
 * Prioritas celah library (FR-05, SCORING_SPEC §1.2): CVE di CISA KEV → Kritis;
 * EPSS ≥ 0,5 → naik satu tingkat (maks. Kritis). Nilai EPSS tertinggi & status KEV dicatat di `vuln`.
 */
export function prioritize(f: RawFinding, kev: Set<string>, epss: Map<string, number>): RawFinding {
  const ids = cves(f);
  if (ids.length === 0) return f;
  const inKev = ids.some((id) => kev.has(id));
  const scores = ids.map((id) => epss.get(id)).filter((x): x is number => typeof x === "number");
  const maxEpss = scores.length ? Math.max(...scores) : undefined;
  let severity = f.severity;
  if (inKev) severity = "critical";
  else if (maxEpss !== undefined && maxEpss >= 0.5) severity = ORDER[Math.min(ORDER.indexOf(severity) + 1, ORDER.length - 1)] as Finding["severity"];
  return { ...f, severity, vuln: { ...f.vuln, kev: inKev, ...(maxEpss !== undefined ? { epss: maxEpss } : {}) } };
}

export interface VulnEnricher {
  enrich(findings: RawFinding[]): Promise<RawFinding[]>;
}

/** Pengayaan KEV (cache harian) + EPSS (batch 50 CVE). Yang dikirim ke FIRST hanya ID CVE. Gagal → temuan apa adanya. */
export function createVulnEnricher(opts: { cacheDir: string; fetchImpl?: typeof fetch; maxAgeMs?: number }): VulnEnricher {
  const fetchImpl = opts.fetchImpl ?? networkFetch;
  const maxAge = opts.maxAgeMs ?? 24 * 60 * 60 * 1000;

  async function loadKev(): Promise<Set<string>> {
    const file = join(opts.cacheDir, "cisa-kev.json");
    const fresh = await stat(file).then((s) => Date.now() - s.mtimeMs < maxAge).catch(() => false);
    if (!fresh) {
      try {
        const res = await fetchImpl(KEV_URL, { signal: AbortSignal.timeout(30_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const ids = ((await res.json()) as { vulnerabilities?: { cveID?: string }[] }).vulnerabilities?.map((v) => v.cveID).filter(Boolean) ?? [];
        await mkdir(opts.cacheDir, { recursive: true });
        await writeFile(file, JSON.stringify(ids));
      } catch {
        /* pakai cache lama bila ada */
      }
    }
    try {
      return new Set(JSON.parse(await readFile(file, "utf8")) as string[]);
    } catch {
      return new Set();
    }
  }

  async function loadEpss(ids: string[]): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    for (let i = 0; i < ids.length; i += 50) {
      try {
        const res = await fetchImpl(`${EPSS_URL}?cve=${ids.slice(i, i + 50).join(",")}`, { signal: AbortSignal.timeout(20_000) });
        if (!res.ok) continue;
        for (const row of ((await res.json()) as { data?: { cve: string; epss: string }[] }).data ?? []) {
          const v = Number(row.epss);
          if (Number.isFinite(v)) out.set(row.cve, v);
        }
      } catch {
        /* batch ini dilewati */
      }
    }
    return out;
  }

  return {
    async enrich(findings) {
      const ids = [...new Set(findings.filter((f) => DEP_RULES.has(f.ruleId)).flatMap(cves))];
      if (ids.length === 0) return findings;
      const [kev, epss] = await Promise.all([loadKev(), loadEpss(ids)]);
      return findings.map((f) => (DEP_RULES.has(f.ruleId) ? prioritize(f, kev, epss) : f));
    },
  };
}
