import { collectPage, type BrowserHandle, type CollectedPage } from "@vibeguard/collector";
import { computeScore } from "@vibeguard/core";
import { purgeExpired, type Db } from "@vibeguard/db";
import { TargetRejectedError, type SafeFetcher } from "@vibeguard/net";
import type { Queue } from "@vibeguard/queue";
import type { WebRule } from "@vibeguard/rules";
import { runTools, type RawFinding, type ToolAdapter } from "@vibeguard/scanner";
import { normalizeFindings, type MarkStatus } from "./normalize.js";
import { saveFindings } from "./scans.js";

export type { WebRule } from "@vibeguard/rules";

export interface WorkerDeps {
  db: Db;
  queue: Queue;
  browser: BrowserHandle;
  fetcher: SafeFetcher;
  rules: WebRule[];
  adapters?: ToolAdapter<CollectedPage>[];
  concurrency?: number;
  toolTimeoutMs?: number;
}

/** Kategori yang dianggap tidak terperiksa bila alatnya gagal (SCORING_SPEC §3 scan parsial). */
const TOOL_CATEGORIES: Record<string, string[]> = { "rule-engine": ["A01", "A02", "A04"] };

class NonRetryableScanError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

function ruleEngine(rules: WebRule[], fetcher: SafeFetcher): ToolAdapter<CollectedPage> {
  return {
    name: "rule-engine",
    version: async () => "1.0",
    available: async () => true,
    async run(page) {
      const out: RawFinding[] = [];
      let failed = 0;
      for (const rule of rules) {
        try {
          out.push(...(await rule.run({ page, fetch: (url, init) => fetcher.fetch(url, init) })));
        } catch {
          failed += 1; // satu aturan rusak tidak menghentikan aturan lain
        }
      }
      if (failed > 0) {
        // tandai alat gagal (scan parsial) tetapi tetap kirim temuan dari aturan yang berhasil
        throw Object.assign(new Error(`${failed} aturan gagal`), { partialFindings: out });
      }
      return out;
    },
  };
}

function setFailed(db: Db, scanId: string, code: string): void {
  db.transaction(() => {
    db.prepare(
      "update scans set status = 'failed', error_code = ?, completed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') where id = ? and status in ('queued','running')",
    ).run(code, scanId);
    db.prepare("insert into audit_log (action, target, scope) values ('scan.failed', ?, ?)").run(scanId, JSON.stringify({ code }));
  })();
}

export async function processScan(scanId: string, deps: WorkerDeps, signal?: AbortSignal): Promise<void> {
  const { db } = deps;
  const scan = db.prepare("select id, target_type, target_value, status from scans where id = ?").get(scanId) as
    | { id: string; target_type: string; target_value: string; status: string }
    | undefined;
  if (!scan || !["queued", "running"].includes(scan.status)) return; // idempoten
  db.prepare("update scans set status = 'running', started_at = coalesce(started_at, strftime('%Y-%m-%dT%H:%M:%fZ','now')) where id = ?").run(scanId);

  try {
    if (scan.target_type !== "url") throw new NonRetryableScanError("unsupported_target");

    let page: CollectedPage;
    try {
      page = await collectPage(scan.target_value, { browser: deps.browser, fetcher: deps.fetcher });
    } catch (err) {
      if (err instanceof TargetRejectedError) throw new NonRetryableScanError("target_rejected");
      throw err; // galat jaringan sementara → dicoba ulang oleh antrian
    }
    if (signal?.aborted) throw new Error("dibatalkan");

    // Aturan in-process; tangkap temuan parsial dari aturan yang berhasil.
    let partialRuleFindings: RawFinding[] = [];
    const engine = ruleEngine(deps.rules, deps.fetcher);
    const wrapped: ToolAdapter<CollectedPage> = {
      ...engine,
      run: (p, s) =>
        engine.run(p, s).catch((e: { partialFindings?: RawFinding[] }) => {
          partialRuleFindings = e.partialFindings ?? [];
          throw e;
        }),
    };
    const tools = await runTools([wrapped, ...(deps.adapters ?? [])], page, { timeoutMs: deps.toolTimeoutMs ?? 30_000 });
    const raws = [...tools.findings, ...partialRuleFindings];

    const knownRules = new Set((db.prepare("select id from rules where enabled = 1").all() as { id: string }[]).map((r) => r.id));
    const marks = new Map(
      (db.prepare("select fingerprint, status from finding_marks where target_value = ?").all(scan.target_value) as {
        fingerprint: string;
        status: MarkStatus;
      }[]).map((m) => [m.fingerprint, m.status]),
    );
    const { findings } = normalizeFindings(raws, { knownRules, marks });
    const failedCategories = tools.runs
      .filter((r) => r.status === "failed" || r.status === "timeout")
      .flatMap((r) => TOOL_CATEGORIES[r.name] ?? []);
    const score = computeScore(findings, { failedCategories });
    const status = tools.partial ? "partial" : "completed";

    db.transaction(() => {
      db.prepare("delete from findings where scan_id = ?").run(scanId);
      db.prepare("delete from scan_tool_runs where scan_id = ?").run(scanId);
      saveFindings(db, scanId, findings);
      const runStmt = db.prepare(
        "insert into scan_tool_runs (scan_id, tool, version, status, duration_ms, error_code) values (?, ?, ?, ?, ?, ?)",
      );
      for (const r of tools.runs) runStmt.run(scanId, r.name, r.version, r.status, r.durationMs, r.errorCode ?? null);
      db.prepare(
        `update scans set status = ?, grade = ?, points = ?, formula_version = ?, error_code = null,
         completed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') where id = ?`,
      ).run(status, score.grade, score.points, score.formulaVersion, scanId);
      db.prepare("insert into audit_log (action, target, scope) values ('scan.complete', ?, ?)").run(
        scan.target_value,
        JSON.stringify({ scanId, status, grade: score.grade, findings: findings.length }),
      );
    })();
  } catch (err) {
    if (err instanceof NonRetryableScanError) return setFailed(db, scanId, err.code);
    throw err;
  }
}

/** Jalankan worker in-process: ambil job dari antrian lokal, proses scan, bersihkan data kedaluwarsa harian. */
export function startWorker(deps: WorkerDeps): { stop(): Promise<void> } {
  deps.queue.onDeadLetter(async ({ scanId }) => setFailed(deps.db, scanId, "scan_failed"));
  deps.queue.workScans((p, signal) => processScan(p.scanId, deps, signal), { concurrency: deps.concurrency ?? 1 });
  purgeExpired(deps.db);
  const purge = setInterval(() => purgeExpired(deps.db), 24 * 60 * 60 * 1000);
  purge.unref();
  return {
    async stop() {
      clearInterval(purge);
      await deps.queue.stop();
    },
  };
}
