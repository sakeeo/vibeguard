import { computeScore, rankFindings, type Finding, type ScanResult } from "@vibeguard/core";
import type { Db } from "@vibeguard/db";

export interface ScanRow {
  id: string;
  target_value: string;
  status: string;
  grade: string | null;
  points: number | null;
  error_code: string | null;
  created_at: string;
}

export function listScans(db: Db, limit = 50): ScanRow[] {
  return db
    .prepare("select id, target_value, status, grade, points, error_code, created_at from scans order by created_at desc limit ?")
    .all(limit) as ScanRow[];
}

/** Hapus semua riwayat scan & tanda temuan. audit_log tetap (append-only, NFR-06). */
export function deleteAllData(db: Db): { scans: number } {
  return db.transaction(() => {
    const n = db.prepare("delete from scans").run().changes;
    db.prepare("delete from finding_marks").run();
    db.prepare("delete from jobs").run();
    db.prepare("insert into audit_log (action, scope) values ('data.delete_all', ?)").run(JSON.stringify({ scans: n }));
    return { scans: n };
  })();
}

/** Nilai scan sebelumnya untuk target yang sama (tanda ↑/↓ di riwayat). */
export function previousGrade(db: Db, scan: ScanRow): string | null {
  const row = db
    .prepare("select grade from scans where target_value = ? and created_at < ? and grade is not null order by created_at desc limit 1")
    .get(scan.target_value, scan.created_at) as { grade: string } | undefined;
  return row?.grade ?? null;
}

export function summarize(findings: Finding[]): ScanResult["counts"] {
  const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const f of findings) if ((f.status ?? "open") === "open") counts[f.severity] += 1;
  return counts;
}

export function scoreAndRank(findings: Finding[]) {
  return { score: computeScore(findings), findings: rankFindings(findings) };
}

/** Label target yang aman untuk tampilan (URL → host+path; supabase:<id> → user@host/db). */
export function displayTarget(db: Db, target: string): string {
  if (target.startsWith("supabase:")) {
    const row = db.prepare("select external_ref from integrations where id = ?").get(target.slice(9)) as { external_ref: string } | undefined;
    return `Supabase · ${row?.external_ref ?? "integrasi dihapus"}`;
  }
  try {
    const u = new URL(target);
    return u.host + (u.pathname === "/" ? "" : u.pathname);
  } catch {
    return target;
  }
}
