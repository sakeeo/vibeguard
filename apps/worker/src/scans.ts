import { computeScore, newId, rankFindings, validateFinding, type Finding, type ScanResult } from "@vibeguard/core";
import type { Db } from "@vibeguard/db";
import type { Queue } from "@vibeguard/queue";
import type { MarkStatus } from "@vibeguard/scanner";

export const RULES_VERSION = "1.0";

export function isConsentRequired(err: unknown): err is ConsentRequiredError {
  return err instanceof Error && err.name === "ConsentRequiredError";
}

export class ConsentRequiredError extends Error {
  constructor() {
    super("Scan URL butuh persetujuan: pastikan Anda pemilik aplikasi atau punya izin (FR-23).");
    this.name = "ConsentRequiredError";
  }
}

/** Target disimpan tanpa query/fragment (DATA_MODEL: target_value tanpa query string). */
export function normalizeTarget(url: URL): string {
  return `${url.origin}${url.pathname}`;
}

export async function createScan(
  db: Db,
  queue: Queue,
  input: { url: string; consent: boolean; validate: (url: string) => URL; projectId?: string },
): Promise<string> {
  if (input.consent !== true) throw new ConsentRequiredError();
  const target = normalizeTarget(input.validate(input.url));
  const id = newId("scn");
  db.transaction(() => {
    db.prepare(
      `insert into scans (id, project_id, target_type, target_value, source, status, rules_version)
       values (?, ?, 'url', ?, 'web', 'queued', ?)`,
    ).run(id, input.projectId ?? null, target, RULES_VERSION);
    db.prepare("insert into audit_log (action, target, scope) values ('scan.create', ?, ?)").run(
      target,
      JSON.stringify({ scanId: id, mode: "passive" }),
    );
  })();
  await queue.enqueueScan({ scanId: id });
  return id;
}

/** Scan database Supabase milik pengguna lewat integrasi tersimpan (Fase 5). */
export async function createSupabaseScan(db: Db, queue: Queue, input: { integrationId: string }): Promise<string> {
  const row = db.prepare("select external_ref from integrations where id = ? and revoked_at is null").get(input.integrationId) as { external_ref: string } | undefined;
  if (!row) throw new Error("Integrasi tidak ditemukan atau sudah dicabut");
  const id = newId("scn");
  const target = `supabase:${input.integrationId}`;
  db.transaction(() => {
    db.prepare(
      `insert into scans (id, target_type, target_value, source, status, rules_version) values (?, 'supabase', ?, 'web', 'queued', ?)`,
    ).run(id, target, RULES_VERSION);
    db.prepare("insert into audit_log (action, target, scope) values ('scan.create', ?, ?)").run(row.external_ref, JSON.stringify({ scanId: id, mode: "metadata" }));
  })();
  await queue.enqueueScan({ scanId: id });
  return id;
}

interface FindingRow {
  id: string;
  rule_id: string;
  fingerprint: string;
  severity: Finding["severity"];
  confidence: NonNullable<Finding["confidence"]>;
  location: string;
  evidence_masked: string | null;
  vuln: string | null;
  explanation: string | null;
  status: NonNullable<Finding["status"]>;
  detail: string;
}

export function loadFindings(db: Db, scanId: string): Finding[] {
  const rows = db.prepare("select * from findings where scan_id = ?").all(scanId) as FindingRow[];
  return rows.flatMap((r) => {
    const detail = JSON.parse(r.detail) as Pick<Finding, "title" | "owasp" | "cwe" | "source" | "remediation">;
    const f: Record<string, unknown> = {
      id: r.id,
      ruleId: r.rule_id,
      ...detail,
      severity: r.severity,
      confidence: r.confidence,
      location: JSON.parse(r.location),
      fingerprint: r.fingerprint,
      status: r.status,
    };
    if (r.evidence_masked !== null) f["evidence"] = r.evidence_masked;
    if (r.vuln !== null) f["vuln"] = JSON.parse(r.vuln);
    if (r.explanation !== null) f["explanation"] = JSON.parse(r.explanation);
    const v = validateFinding(f);
    return v.ok ? [v.value] : [];
  });
}

export function saveFindings(db: Db, scanId: string, findings: Finding[]): void {
  const stmt = db.prepare(
    `insert into findings (id, scan_id, rule_id, fingerprint, severity, confidence, location, evidence_masked, vuln, explanation, status, detail)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const f of findings) {
    stmt.run(
      f.id,
      scanId,
      f.ruleId,
      f.fingerprint,
      f.severity,
      f.confidence ?? "firm",
      JSON.stringify(f.location),
      f.evidence ?? null,
      f.vuln ? JSON.stringify(f.vuln) : null,
      f.explanation ? JSON.stringify(f.explanation) : null,
      f.status ?? "open",
      JSON.stringify({ title: f.title, owasp: f.owasp, cwe: f.cwe, source: f.source, remediation: f.remediation }),
    );
  }
}

interface ScanRow {
  id: string;
  project_id: string | null;
  target_type: "url" | "repo" | "supabase";
  target_value: string;
  status: ScanResult["status"];
  grade: string | null;
  points: number | null;
  formula_version: string | null;
  started_at: string | null;
  completed_at: string | null;
  expires_at: string;
}

/** Susun ScanResult (INTERFACE_CONTRACT §1.2) dari database lokal. */
export function getScanResult(db: Db, scanId: string): ScanResult {
  const s = db.prepare("select * from scans where id = ?").get(scanId) as ScanRow | undefined;
  if (!s) throw new Error(`scan ${scanId} tidak ditemukan`);
  const findings = rankFindings(loadFindings(db, scanId));
  const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const f of findings) if ((f.status ?? "open") === "open") counts[f.severity] += 1;
  const tools = (
    db.prepare("select tool, version, status, duration_ms from scan_tool_runs where scan_id = ? order by tool").all(scanId) as {
      tool: string;
      version: string;
      status: "ok" | "failed" | "timeout" | "skipped";
      duration_ms: number | null;
    }[]
  ).map((t) => ({ name: t.tool, version: t.version, status: t.status, ...(t.duration_ms !== null ? { durationMs: t.duration_ms } : {}) }));
  const result: ScanResult = {
    id: s.id,
    schemaVersion: "1.0.0",
    projectId: s.project_id,
    target: { type: s.target_type, value: s.target_value },
    mode: "passive",
    status: s.status,
    counts,
    tools,
    findings,
    truncated: false,
    expiresAt: s.expires_at,
  };
  if (s.grade && s.points !== null && s.formula_version) {
    result.score = { grade: s.grade as "A", points: s.points, formulaVersion: s.formula_version };
  }
  if (s.started_at) result.startedAt = s.started_at;
  if (s.completed_at) result.completedAt = s.completed_at;
  return result;
}

/** FR-08: tandai temuan per target + fingerprint, wajib dengan alasan. */
export function markFinding(
  db: Db,
  input: { scanId: string; fingerprint: string; status: MarkStatus; reason: string },
): void {
  const reason = input.reason.trim();
  if (reason.length === 0 || reason.length > 1000) throw new Error("alasan wajib diisi (1–1000 karakter)");
  db.transaction(() => {
    const row = db
      .prepare(
        "select s.target_value, f.rule_id from findings f join scans s on s.id = f.scan_id where f.scan_id = ? and f.fingerprint = ?",
      )
      .get(input.scanId, input.fingerprint) as { target_value: string; rule_id: string } | undefined;
    if (!row) throw new Error("temuan tidak ditemukan");
    db.prepare(
      `insert into finding_marks (target_value, fingerprint, rule_id, status, reason) values (?, ?, ?, ?, ?)
       on conflict(target_value, fingerprint) do update set status = excluded.status, reason = excluded.reason,
       created_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`,
    ).run(row.target_value, input.fingerprint, row.rule_id, input.status, reason);
    db.prepare("update findings set status = ? where scan_id = ? and fingerprint = ?").run(input.status, input.scanId, input.fingerprint);
    // skor scan ini dihitung ulang supaya konsisten dengan tanda
    const findings = loadFindings(db, input.scanId);
    const score = computeScore(findings);
    db.prepare("update scans set grade = ?, points = ? where id = ?").run(score.grade, score.points, input.scanId);
    db.prepare("insert into audit_log (action, target, scope) values ('finding.mark', ?, ?)").run(
      row.target_value,
      JSON.stringify({ scanId: input.scanId, fingerprint: input.fingerprint, status: input.status }),
    );
  })();
}
