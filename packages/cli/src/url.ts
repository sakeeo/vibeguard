import { homedir } from "node:os";
import { join } from "node:path";
import { collectPage, launchBrowser } from "@vibeguard/collector";
import { computeScore, rankFindings } from "@vibeguard/core";
import { createSafeFetcher } from "@vibeguard/net";
import { createVulnEnricher, loadRetireRepository, RULE_META, webRules } from "@vibeguard/rules";
import { normalizeFindings, type RawFinding, type ToolRun } from "@vibeguard/scanner";
import type { EngineSummary } from "./output.js";

export class ConsentError extends Error {
  constructor() {
    super("Scan URL butuh persetujuan: tambahkan --i-own-this bila Anda pemilik aplikasi atau punya izin (FR-23).");
    this.name = "ConsentError";
  }
}

/** Scan URL pasif lokal (tanpa dashboard/DB): pengumpul Playwright lewat safe fetcher + aturan web. */
export async function scanUrlLocal(url: string, opts: { consent: boolean; offline?: boolean }): Promise<EngineSummary> {
  if (!opts.consent) throw new ConsentError();
  const fetcher = createSafeFetcher();
  const target = fetcher.validate(url).toString(); // tolak alamat internal sebelum membuka browser
  const retire = opts.offline
    ? undefined
    : await loadRetireRepository({ cacheDir: join(process.env["VIBEGUARD_DATA_DIR"] || join(homedir(), ".vibeguard"), "cache") }).catch(() => undefined);
  const browser = await launchBrowser();
  try {
    const page = await collectPage(target, { browser, fetcher });
    const runs: ToolRun[] = [];
    const raws: RawFinding[] = [];
    const start = Date.now();
    let failed = 0;
    const cacheDir = join(process.env["VIBEGUARD_DATA_DIR"] || join(homedir(), ".vibeguard"), "cache");
    for (const rule of webRules(retire ? { retire, enricher: createVulnEnricher({ cacheDir }) } : {})) {
      try {
        raws.push(...(await rule.run({ page, fetch: (u, i) => fetcher.fetch(u, i) })));
      } catch {
        failed += 1;
      }
    }
    runs.push({ name: "rule-engine", version: "1.0", status: failed ? "failed" : "ok", durationMs: Date.now() - start, ...(failed ? { errorCode: "tool_error" as const } : {}) });
    const { findings } = normalizeFindings(raws, { knownRules: new Set(Object.keys(RULE_META)), marks: new Map() });
    const score = computeScore(findings, { failedCategories: failed ? ["A01", "A02", "A04"] : [] });
    const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    for (const f of findings) counts[f.severity] += 1;
    return { targetType: "url", target, findings: rankFindings(findings), runs, partial: failed > 0, score, counts };
  } finally {
    await browser.close();
    await fetcher.close();
  }
}
