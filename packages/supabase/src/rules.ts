import { finding } from "@vibeguard/rules";
import type { RawFinding } from "@vibeguard/scanner";
import type { DbMetadata } from "./metadata.js";

const PUBLIC_ROLES = new Set(["anon", "authenticated", "PUBLIC", "public"]);
const DATA_PRIVS = new Set(["SELECT", "INSERT", "UPDATE", "DELETE"]);
const SENSITIVE_BUCKET = /(invoice|faktur|ktp|kyc|passport|paspor|identity|identitas|document|dokumen|private|privat|receipt|kwitansi|payment|pembayaran|contract|kontrak|medical|medis|salary|gaji)/i;

const isTrue = (expr: string | null) => expr !== null && expr.replace(/[\s()]/g, "").toLowerCase() === "true";

/**
 * Aturan metadata Supabase (RULE_CATALOG VG-SUPA-002/003/004/006). Deterministik dari katalog
 * Postgres; tidak membaca isi tabel. Lint splinter belum dijalankan (pekerjaan lanjutan).
 */
export function supabaseMetadataRules(meta: DbMetadata): RawFinding[] {
  const out: RawFinding[] = [];
  const rlsOn = new Map(meta.tables.map((t) => [`${t.schema}.${t.name}`, t.rls]));

  for (const t of meta.tables) {
    const obj = `${t.schema}.${t.name}`;
    const publicGrants = t.grants.filter((g) => PUBLIC_ROLES.has(g.grantee));
    if (!t.rls) {
      const exposed = publicGrants.filter((g) => DATA_PRIVS.has(g.privilege));
      out.push(
        finding("VG-SUPA-002", {
          severity: exposed.length > 0 ? "critical" : "medium",
          location: { dbObject: obj },
          evidence: exposed.length > 0
            ? `RLS mati; ${[...new Set(exposed.map((g) => `${g.grantee}:${g.privilege}`))].join(", ")}`
            : "RLS mati; saat ini tanpa grant ke anon/authenticated",
          title: `RLS mati di tabel ${obj}`,
        }),
      );
    }
    const truncate = publicGrants.filter((g) => g.privilege === "TRUNCATE");
    if (truncate.length > 0) {
      out.push(
        finding("VG-SUPA-004", {
          severity: "high",
          location: { dbObject: obj },
          evidence: `TRUNCATE untuk ${truncate.map((g) => g.grantee).join(", ")} (tidak tunduk pada RLS)`,
          title: `Role publik bisa mengosongkan tabel ${obj} (TRUNCATE)`,
        }),
      );
    }
  }

  for (const p of meta.policies) {
    const obj = `${p.schema}.${p.table}`;
    if (!p.permissive || rlsOn.get(obj) === false) continue; // RLS mati sudah dilaporkan VG-SUPA-002
    const roles = p.roles.map((r) => (r === "public" ? "PUBLIC" : r));
    const publicRoles = roles.filter((r) => PUBLIC_ROLES.has(r));
    if (publicRoles.length === 0) continue;
    const openRead = isTrue(p.qual);
    const openWrite = isTrue(p.withCheck) || (p.cmd !== "SELECT" && p.cmd !== "INSERT" && isTrue(p.qual));
    if (!openRead && !openWrite) continue;
    const writes = p.cmd !== "SELECT";
    const anonLike = publicRoles.some((r) => r === "anon" || r === "PUBLIC");
    const severity = writes ? "critical" : anonLike ? "high" : "medium";
    out.push(
      finding("VG-SUPA-003", {
        severity,
        location: { dbObject: `${obj}/${p.name}` },
        evidence: `policy ${p.cmd} untuk ${publicRoles.join(", ")} memakai kondisi true`,
        title: `Policy "${p.name}" di ${obj} mengizinkan ${writes ? "perubahan" : "pembacaan"} semua baris`,
      }),
    );
  }

  for (const b of meta.buckets) {
    if (!b.public) continue;
    const sensitive = SENSITIVE_BUCKET.test(b.id) || SENSITIVE_BUCKET.test(b.name);
    out.push(
      finding("VG-SUPA-006", {
        severity: sensitive ? "medium" : "info",
        location: { dbObject: `storage.${b.id}` },
        evidence: sensitive ? "bucket publik dengan nama yang mengindikasikan dokumen sensitif" : "bucket publik",
        title: `Bucket Storage "${b.id}" publik`,
      }),
    );
  }
  return out;
}
