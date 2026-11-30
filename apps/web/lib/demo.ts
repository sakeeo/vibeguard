import { existsSync } from "node:fs";
import { join } from "node:path";
import type { ScanResult } from "@vibeguard/core";
import { loadFixtures, RULE_META, runFixture, webRules } from "@vibeguard/rules";
import { normalizeFindings } from "@vibeguard/worker";
import { scoreAndRank, summarize } from "./data";

/** Aplikasi korpus yang digabung menjadi satu laporan contoh. */
const DEMO_FIXTURES = ["supabase-open-profiles", "secrets-in-bundle", "headers-weak", "sourcemap-and-stack", "old-jquery"];

function corpusDir(): string | undefined {
  const candidates = [process.env["VIBEGUARD_CORPUS_DIR"], join(process.cwd(), "corpus"), join(process.cwd(), "..", "..", "corpus")];
  return candidates.find((d): d is string => !!d && existsSync(join(d, "_data")));
}

const KEY = Symbol.for("vibeguard.demo");
type G = typeof globalThis & { [KEY]?: Promise<ScanResult | undefined> };

/** Laporan contoh: aturan ASLI dijalankan pada aplikasi rentan buatan sendiri di korpus (bukan data karangan). */
export function demoReport(): Promise<ScanResult | undefined> {
  const g = globalThis as G;
  g[KEY] ??= (async () => {
    const dir = corpusDir();
    if (!dir) return undefined;
    const { readFileSync } = await import("node:fs");
    const retire = JSON.parse(readFileSync(join(dir, "_data", "retire-subset.json"), "utf8"));
    const rules = webRules({ retire });
    const fixtures = loadFixtures(dir).filter((f) => DEMO_FIXTURES.includes(f.name));
    const raws = (await Promise.all(fixtures.map((f) => runFixture(f, rules)))).flatMap((r) => r.findings);
    const { findings } = normalizeFindings(raws, { knownRules: new Set(Object.keys(RULE_META)), marks: new Map() });
    const { score, findings: ranked } = scoreAndRank(findings);
    return {
      id: "scn_contohdemo00000000",
      schemaVersion: "1.0.0",
      projectId: null,
      target: { type: "url", value: "https://app.example.com/" },
      mode: "passive",
      status: "completed",
      score,
      counts: summarize(ranked),
      tools: [{ name: "rule-engine", version: "1.0", status: "ok" }],
      findings: ranked,
      truncated: false,
      expiresAt: new Date(Date.now() + 90 * 864e5).toISOString(),
    } satisfies ScanResult;
  })();
  return g[KEY];
}
