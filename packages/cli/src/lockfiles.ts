import type { Finding } from "@vibeguard/core";
import { networkFetch } from "@vibeguard/net";

export interface Pkg {
  name: string;
  version: string;
}

export const LOCKFILES = ["package-lock.json", "pnpm-lock.yaml", "yarn.lock"];

/** Ambil (nama, versi) paket npm dari lockfile. Parser sederhana dan deterministik, tanpa eksekusi kode. */
export function parseLockfile(fileName: string, text: string): Pkg[] {
  const out: Pkg[] = [];
  if (fileName.endsWith("package-lock.json")) {
    const lock = JSON.parse(text) as { packages?: Record<string, { version?: string }>; dependencies?: Record<string, { version?: string }> };
    for (const [path, info] of Object.entries(lock.packages ?? {})) {
      const name = path.split("node_modules/").pop();
      if (path && name && info.version) out.push({ name, version: info.version });
    }
    if (!lock.packages) for (const [name, info] of Object.entries(lock.dependencies ?? {})) if (info.version) out.push({ name, version: info.version });
  } else if (fileName.endsWith("pnpm-lock.yaml")) {
    const section = text.split(/^snapshots:/m)[0]?.split(/^packages:/m)[1] ?? "";
    for (const m of section.matchAll(/^ {2}['"]?\/?((?:@[^/@\s'"]+\/)?[^@\s'"(]+)@([^(\s:'"]+)/gm)) {
      out.push({ name: m[1] as string, version: m[2] as string });
    }
  } else if (fileName.endsWith("yarn.lock")) {
    for (const block of text.split(/\n\s*\n/)) {
      const head = /^"?((?:@[^/@\s"]+\/)?[^@\s"]+)@/m.exec(block);
      const ver = /^\s+version:? "?([^"\s]+)"?/m.exec(block);
      if (head?.[1] && ver?.[1]) out.push({ name: head[1], version: ver[1] });
    }
  }
  const seen = new Set<string>();
  return out.filter((p) => {
    const k = `${p.name}@${p.version}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const GHSA: Record<string, Finding["severity"]> = { CRITICAL: "critical", HIGH: "high", MODERATE: "medium", MEDIUM: "medium", LOW: "low" };

export function osvSeverity(vuln: { database_specific?: { severity?: string } }): Finding["severity"] {
  return GHSA[(vuln.database_specific?.severity ?? "").toUpperCase()] ?? "medium";
}

export interface OsvVuln {
  id: string;
  aliases?: string[];
  database_specific?: { severity?: string; cwe_ids?: string[] };
  affected?: { ranges?: { events?: { fixed?: string }[] }[] }[];
}

/** Coba ulang permintaan jaringan sementara (koneksi putus, 5xx) dengan backoff. */
async function withRetry<T>(fn: () => Promise<T>, attempts = 3, baseMs = 1_000): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, baseMs * 2 ** i));
    }
  }
  throw last;
}

/**
 * Tanyakan OSV (https://osv.dev) celah untuk daftar paket. Yang dikirim hanya nama+versi paket npm
 * (tanpa kode sumber). Detail celah dibatasi `maxDetails` permintaan.
 */
export async function queryOsv(
  pkgs: Pkg[],
  fetchImpl: typeof fetch = networkFetch,
  maxDetails = 200,
  retries: { attempts: number; baseMs: number } = { attempts: 3, baseMs: 1_000 },
): Promise<Map<string, OsvVuln[]>> {
  const result = new Map<string, OsvVuln[]>();
  const ids = new Map<string, string[]>();
  for (let i = 0; i < pkgs.length; i += 1000) {
    const chunk = pkgs.slice(i, i + 1000);
    const data = await withRetry(async () => {
      const res = await fetchImpl("https://api.osv.dev/v1/querybatch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ queries: chunk.map((p) => ({ package: { name: p.name, ecosystem: "npm" }, version: p.version })) }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`OSV HTTP ${res.status}`);
      return (await res.json()) as { results: { vulns?: { id: string }[] }[] };
    }, retries.attempts, retries.baseMs);
    data.results.forEach((r, j) => {
      const p = chunk[j] as Pkg;
      if (r.vulns?.length) ids.set(`${p.name}@${p.version}`, r.vulns.map((v) => v.id));
    });
  }
  const details = new Map<string, OsvVuln>();
  const unique = [...new Set([...ids.values()].flat())].slice(0, maxDetails);
  for (let i = 0; i < unique.length; i += 8) {
    await Promise.all(
      unique.slice(i, i + 8).map(async (id) => {
        // Detail gagal tidak menggagalkan pengecekan: ID celah tetap dilaporkan (keparahan default sedang).
        try {
          const r = await withRetry(() => fetchImpl(`https://api.osv.dev/v1/vulns/${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(15_000) }), 2, retries.baseMs);
          if (r.ok) details.set(id, (await r.json()) as OsvVuln);
        } catch {
          /* lanjut tanpa detail */
        }
      }),
    );
  }
  for (const [key, list] of ids) result.set(key, list.map((id) => details.get(id) ?? { id }));
  return result;
}
