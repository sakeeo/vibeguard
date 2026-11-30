import type { RawFinding } from "@vibeguard/scanner";
import { finding } from "../meta.js";
import type { WebRule } from "../types.js";
import { decodeJwtPayload, JWT_RE, PII_NAME, sources, unique } from "../util.js";

const MAX_TABLES = 25; // 25 × 1 req/detik tetap di bawah target p90 60 detik (RULE_CATALOG catatan engineering)

/** Total baris dari header Content-Range PostgREST, mis. "0-0/42" atau "*\/42". */
export function rowCountFromContentRange(v: string | undefined): number | undefined {
  const m = /\/(\d+)$/.exec(v ?? "");
  return m ? Number(m[1]) : undefined;
}

/**
 * VG-SUPA-001 (mode pasif): pakai anon key yang memang publik di bundle untuk menanyakan JUMLAH baris
 * tabel yang dirujuk kode. HEAD + Prefer: count=exact → isi baris tidak pernah dikirim (FR-12).
 */
export const supabaseOpenTableRule: WebRule = {
  id: "VG-SUPA-001",
  async run({ page, fetch }) {
    const text = sources(page).map((s) => s.content).join("\n");
    const projectUrls = unique([...text.matchAll(/https:\/\/([a-z0-9]{20})\.supabase\.co\b/g)].map((m) => m[0]));
    if (projectUrls.length === 0) return [];

    const anonByRef = new Map<string, string>();
    for (const m of text.matchAll(JWT_RE)) {
      const p = decodeJwtPayload(m[0]);
      if (p?.["role"] === "anon" && typeof p["ref"] === "string") anonByRef.set(p["ref"], m[0]);
    }
    const publishable = /\bsb_publishable_[0-9A-Za-z_-]{20,}\b/.exec(text)?.[0];
    const tables = unique([...text.matchAll(/\.from\(\s*["'`]([A-Za-z_][A-Za-z0-9_]{0,62})["'`]\s*\)/g)].map((m) => m[1] as string)).slice(0, MAX_TABLES);

    const out: RawFinding[] = [];
    for (const base of projectUrls) {
      const ref = /https:\/\/([a-z0-9]{20})\./.exec(base)?.[1] ?? "";
      const key = anonByRef.get(ref) ?? publishable;
      if (!key) continue;
      const headers: Record<string, string> = { apikey: key, prefer: "count=exact" };
      if (key.startsWith("eyJ")) headers["authorization"] = `Bearer ${key}`;
      for (const table of tables) {
        const url = `${base}/rest/v1/${encodeURIComponent(table)}?select=*`;
        let rows: number | undefined;
        try {
          const res = await fetch(url, { method: "HEAD", headers });
          if (res.status === 200 || res.status === 206) rows = rowCountFromContentRange(res.headers["content-range"]);
        } catch {
          continue; // galat jaringan pada satu tabel tidak menghentikan tabel lain
        }
        if (rows === undefined || rows < 1) continue;
        out.push(
          finding("VG-SUPA-001", {
            severity: PII_NAME.test(table) ? "critical" : "high",
            location: { url: `${base}/rest/v1/${table}`, dbObject: `public.${table}` },
            evidence: `HEAD anon → ${rows} baris terbaca (isi tidak diambil)`,
            title: `Siapa pun bisa membaca tabel ${table} tanpa login`,
          }),
        );
      }
    }
    return out;
  },
};
