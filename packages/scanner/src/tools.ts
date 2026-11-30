import type { Finding } from "@vibeguard/core";

/** Temuan mentah dari aturan/alat, sebelum normalisasi (ID, fingerprint, penyamaran). */
export interface RawFinding {
  ruleId: string;
  title: string;
  severity: Finding["severity"];
  confidence?: Finding["confidence"];
  owasp: string[];
  cwe: string[];
  source: Finding["source"];
  location: Finding["location"];
  /** Nilai secret mentah: HANYA di memori, disamarkan normalizer dan tidak pernah disimpan (FR-11). */
  secret?: string;
  /** Bukti non-rahasia (mis. "rowCount>0"). Tidak boleh berisi data target (FR-12). */
  evidence?: string;
  remediation: Finding["remediation"];
  vuln?: Finding["vuln"];
}

export type ToolStatus = "ok" | "failed" | "timeout" | "skipped";

export interface ToolRun {
  name: string;
  version: string;
  status: ToolStatus;
  durationMs: number;
  /** Kode galat saja; pesan mentah bisa berisi data target sehingga tidak disimpan. */
  errorCode?: "tool_error" | "timeout" | "unavailable";
}

export interface ToolAdapter<Ctx> {
  name: string;
  version(): Promise<string>;
  available(): Promise<boolean>;
  run(ctx: Ctx, signal: AbortSignal): Promise<RawFinding[]>;
}

export interface ToolsResult {
  findings: RawFinding[];
  runs: ToolRun[];
  partial: boolean;
}

class ToolTimeout extends Error {}

async function runOne<Ctx>(a: ToolAdapter<Ctx>, ctx: Ctx, timeoutMs: number): Promise<{ run: ToolRun; findings: RawFinding[] }> {
  const start = Date.now();
  const ms = () => Date.now() - start;
  if (!(await a.available().catch(() => false))) {
    return { run: { name: a.name, version: "unknown", status: "skipped", durationMs: 0, errorCode: "unavailable" }, findings: [] };
  }
  const version = await a.version().catch(() => "unknown");
  const ac = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  try {
    const findings = await Promise.race([
      a.run(ctx, ac.signal),
      new Promise<never>((_r, reject) => {
        timer = setTimeout(() => {
          ac.abort();
          reject(new ToolTimeout());
        }, timeoutMs);
      }),
    ]);
    return { run: { name: a.name, version, status: "ok", durationMs: ms() }, findings };
  } catch (err) {
    const timeout = err instanceof ToolTimeout;
    return {
      run: { name: a.name, version, status: timeout ? "timeout" : "failed", durationMs: ms(), errorCode: timeout ? "timeout" : "tool_error" },
      findings: [],
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Jalankan semua adapter paralel. Satu alat gagal tidak menggagalkan scan (NFR-14). */
export async function runTools<Ctx>(adapters: ToolAdapter<Ctx>[], ctx: Ctx, opts: { timeoutMs: number }): Promise<ToolsResult> {
  const results = await Promise.all(adapters.map((a) => runOne(a, ctx, opts.timeoutMs)));
  return {
    findings: results.flatMap((r) => r.findings),
    runs: results.map((r) => r.run),
    partial: results.some((r) => r.run.status === "failed" || r.run.status === "timeout"),
  };
}
