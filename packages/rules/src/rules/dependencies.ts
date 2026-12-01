import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Finding } from "@vibeguard/core";
import { networkFetch } from "@vibeguard/net";
import type { RawFinding } from "@vibeguard/scanner";
import { finding } from "../meta.js";
import type { VulnEnricher } from "../enrich.js";
import type { WebRule } from "../types.js";

/** Format jsrepository.json retire.js (Apache-2.0). */
export interface RetireRepository {
  [library: string]: {
    extractors?: { filecontent?: string[]; uri?: string[]; filename?: string[] };
    vulnerabilities?: {
      below?: string;
      atOrAbove?: string;
      severity?: string;
      cwe?: string[];
      identifiers?: { CVE?: string[]; githubID?: string; summary?: string };
    }[];
  };
}

export const RETIRE_REPOSITORY_URL = "https://raw.githubusercontent.com/RetireJS/retire.js/master/repository/jsrepository.json";
const VERSION = "[0-9][0-9.a-z_\\-]+";

/** Bandingkan versi ala retire.js: segmen numerik dibanding angka, sisanya string. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(/[.-]/);
  const pb = b.split(/[.-]/);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i];
    const y = pb[i];
    if (x === undefined) return /^\d+$/.test(y ?? "") ? -1 : 1; // 1.0 < 1.0.1, tetapi 1.0 > 1.0-beta
    if (y === undefined) return /^\d+$/.test(x) ? 1 : -1;
    const nx = /^\d+$/.test(x) ? Number(x) : NaN;
    const ny = /^\d+$/.test(y) ? Number(y) : NaN;
    if (!Number.isNaN(nx) && !Number.isNaN(ny)) {
      if (nx !== ny) return nx - ny;
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

function compile(pattern: string): RegExp | undefined {
  try {
    return new RegExp(pattern.replace("§§version§§", VERSION));
  } catch {
    return undefined;
  }
}

export interface DetectedLibrary {
  name: string;
  version: string;
  url: string;
}

export function detectLibraries(repo: RetireRepository, scripts: { url: string | null; content: string }[]): DetectedLibrary[] {
  const found = new Map<string, DetectedLibrary>();
  for (const [name, lib] of Object.entries(repo)) {
    if (name === "retire-example") continue;
    const ex = lib.extractors ?? {};
    for (const s of scripts) {
      const where = s.url ?? "inline";
      const head = s.content.slice(0, 200_000);
      const fileName = s.url ? (new URL(s.url).pathname.split("/").pop() ?? "") : "";
      const candidates: [string[] | undefined, string][] = [
        [ex.uri, s.url ?? ""],
        [ex.filename, fileName],
        [ex.filecontent, head],
      ];
      for (const [patterns, subject] of candidates) {
        for (const p of patterns ?? []) {
          const raw = subject ? compile(p)?.exec(subject)?.[1] : undefined;
          // Pola nama file bisa ikut menangkap sufiks build (mis. "1.12.4.min") → normalkan.
          const v = raw?.replace(/[.-]min$/i, "").replace(/[.-]$/, "");
          if (v) found.set(`${name}@${v}`, { name, version: v, url: where });
        }
      }
    }
  }
  return [...found.values()];
}

const SEVERITY: Record<string, Finding["severity"]> = { critical: "critical", high: "high", medium: "medium", low: "low" };

export function vulnerabilitiesFor(repo: RetireRepository, lib: DetectedLibrary) {
  return (repo[lib.name]?.vulnerabilities ?? []).filter(
    (v) => (!v.below || compareVersions(lib.version, v.below) < 0) && (!v.atOrAbove || compareVersions(lib.version, v.atOrAbove) >= 0),
  );
}

/**
 * VG-DEP-001: satu temuan per (library, versi), dengan daftar CVE. Keparahan = terberat dari retire.js.
 * Pengayaan CVSS 4.0/EPSS/KEV (FR-05) belum dikerjakan — dicatat sebagai pekerjaan lanjutan.
 */
export function createDependencyRule(repo: RetireRepository, enricher?: VulnEnricher): WebRule {
  return {
    id: "VG-DEP-001",
    async run({ page }) {
      const out = new Map<string, RawFinding>();
      for (const lib of detectLibraries(repo, page.scripts)) {
        const vulns = vulnerabilitiesFor(repo, lib);
        if (vulns.length === 0) continue;
        const key = `${lib.name}@${lib.version}`;
        if (out.has(key)) continue;
        const sev = vulns
          .map((v) => SEVERITY[v.severity ?? ""] ?? "medium")
          .sort((a, b) => ["critical", "high", "medium", "low", "info"].indexOf(a) - ["critical", "high", "medium", "low", "info"].indexOf(b))[0] as Finding["severity"];
        const ids = [...new Set(vulns.flatMap((v) => [...(v.identifiers?.CVE ?? []), ...(v.identifiers?.githubID ? [v.identifiers.githubID] : [])]))];
        const fixedIn = vulns.map((v) => v.below).filter((b): b is string => !!b).sort(compareVersions).at(-1);
        const cwe = [...new Set(vulns.flatMap((v) => v.cwe ?? []).filter((c) => /^CWE-\d+$/.test(c)))];
        out.set(
          key,
          finding("VG-DEP-001", {
            severity: sev,
            location: { url: lib.url === "inline" ? page.finalUrl : lib.url, component: key },
            evidence: `${key}: ${vulns.length} celah diketahui${ids.length ? ` (${ids.slice(0, 5).join(", ")})` : ""}`,
            title: `${lib.name} ${lib.version} punya ${vulns.length} celah keamanan yang diketahui`,
            ...(cwe.length ? { cwe } : {}),
            vuln: { ids, ...(fixedIn ? { fixedIn } : {}) },
            remediation: { summary: `Perbarui ${lib.name} ke versi ${fixedIn ?? "terbaru"} atau lebih baru.` },
          }),
        );
      }
      const list = [...out.values()];
      return enricher ? enricher.enrich(list) : list;
    },
  };
}

/** Unduh repositori retire.js dengan cache harian (NFR-12). Galat jaringan → pakai cache lama bila ada. */
export async function loadRetireRepository(opts: { cacheDir: string; maxAgeMs?: number; fetchImpl?: typeof fetch }): Promise<RetireRepository> {
  const file = join(opts.cacheDir, "retire-jsrepository.json");
  const maxAge = opts.maxAgeMs ?? 24 * 60 * 60 * 1000;
  const fresh = await stat(file).then((s) => Date.now() - s.mtimeMs < maxAge).catch(() => false);
  if (!fresh) {
    try {
      const res = await (opts.fetchImpl ?? networkFetch)(RETIRE_REPOSITORY_URL, { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      JSON.parse(text);
      await mkdir(opts.cacheDir, { recursive: true });
      await writeFile(file, text);
    } catch (err) {
      const cached = await readFile(file, "utf8").catch(() => undefined);
      if (cached === undefined) throw new Error(`repositori retire.js tidak tersedia: ${(err as Error).message}`, { cause: err });
      return JSON.parse(cached) as RetireRepository;
    }
  }
  return JSON.parse(await readFile(file, "utf8")) as RetireRepository;
}
