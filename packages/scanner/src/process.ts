import { spawn, type ChildProcessByStdio, type SpawnOptions } from "node:child_process";
import type { Readable } from "node:stream";

export interface RunProcessOptions {
  timeoutMs?: number;
  maxOutputBytes?: number;
  cwd?: string;
  /** Variabel tambahan. Env induk TIDAK diwariskan kecuali PATH/HOME/locale (key LLM dll. tidak bocor). */
  env?: Record<string, string>;
  signal?: AbortSignal;
}

export interface ProcessResult {
  exitCode: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  truncated: boolean;
  durationMs: number;
}

const INHERITED_ENV = ["PATH", "HOME", "LANG", "LC_ALL", "TMPDIR", "SystemRoot", "TEMP", "TMP"];

/**
 * Jalankan alat pihak ketiga sebagai proses terpisah (ADR-0003) dalam grup proses sendiri,
 * sehingga timeout/abort mematikan seluruh turunannya.
 */
export function runProcess(cmd: string, args: string[], opts: RunProcessOptions = {}): Promise<ProcessResult> {
  const timeoutMs = opts.timeoutMs ?? 60_000;
  const maxBytes = opts.maxOutputBytes ?? 20_000_000;
  const env: Record<string, string> = {};
  for (const k of INHERITED_ENV) if (process.env[k] !== undefined) env[k] = process.env[k] as string;
  Object.assign(env, opts.env);

  return new Promise((resolve, reject) => {
    const start = Date.now();
    const spawnOpts: SpawnOptions = {
      env: env as NodeJS.ProcessEnv, // env minimal; Next menambah NODE_ENV wajib di tipe ProcessEnv
      detached: process.platform !== "win32", // grup proses sendiri
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      ...(opts.cwd !== undefined ? { cwd: opts.cwd } : {}),
    };
    const child = spawn(cmd, args, spawnOpts) as ChildProcessByStdio<null, Readable, Readable>;
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    let outSize = 0;
    let errSize = 0;
    let truncated = false;
    let timedOut = false;

    const killTree = () => {
      timedOut = true;
      try {
        if (child.pid !== undefined && process.platform !== "win32") process.kill(-child.pid, "SIGKILL");
        else child.kill("SIGKILL");
      } catch {
        /* sudah mati */
      }
    };
    const timer = setTimeout(killTree, timeoutMs);
    const onAbort = () => killTree();
    opts.signal?.addEventListener("abort", onAbort, { once: true });

    const collect = (bufs: Buffer[], size: number, chunk: Buffer): number => {
      if (size >= maxBytes) {
        truncated = true;
        return size;
      }
      const take = chunk.subarray(0, maxBytes - size);
      if (take.length < chunk.length) truncated = true;
      bufs.push(take);
      return size + take.length;
    };
    child.stdout.on("data", (c: Buffer) => (outSize = collect(out, outSize, c)));
    child.stderr.on("data", (c: Buffer) => (errSize = collect(err, errSize, c)));

    child.on("error", (e: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      opts.signal?.removeEventListener("abort", onAbort);
      reject(e.code === "ENOENT" ? Object.assign(new Error(`alat tidak ditemukan: ${cmd} (ENOENT)`), { code: "ENOENT" }) : e);
    });
    child.on("close", (code: number | null) => {
      clearTimeout(timer);
      opts.signal?.removeEventListener("abort", onAbort);
      if (timedOut) killTree(); // pastikan cucu ikut mati
      resolve({
        exitCode: code,
        stdout: Buffer.concat(out).toString("utf8"),
        stderr: Buffer.concat(err).toString("utf8"),
        timedOut,
        truncated,
        durationMs: Date.now() - start,
      });
    });
  });
}
