import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Io } from "./cli.js";

export interface UiLaunch {
  launcher: string;
  mode: "standalone" | "start" | "dev";
  env: Record<string, string>;
}

/**
 * Cari dashboard yang bisa dijalankan:
 * 1. paket npm: `dashboard/` (Next standalone, disertakan saat `npm pack`);
 * 2. clone repo: `apps/web/scripts/start.mjs` (mode `start`, atau `dev` dengan `--dev`).
 */
export function findDashboard(fromDir: string, dev: boolean): UiLaunch | null {
  let dir = fromDir;
  for (let i = 0; i < 6; i++) {
    const bundled = join(dir, "dashboard");
    if (existsSync(join(bundled, "start.mjs")) && existsSync(join(bundled, "apps", "web", "server.js"))) {
      return {
        launcher: join(bundled, "start.mjs"),
        mode: "standalone",
        env: { VIBEGUARD_STANDALONE_SERVER: join(bundled, "apps", "web", "server.js"), VIBEGUARD_CORPUS_DIR: join(bundled, "corpus") },
      };
    }
    const repo = join(dir, "apps", "web", "scripts", "start.mjs");
    if (existsSync(repo)) return { launcher: repo, mode: dev ? "dev" : "start", env: {} };
    dir = dirname(dir);
  }
  return null;
}

/** `vibeguard ui [--port N] [--host H] [--dev]`: jalankan dashboard lokal di 127.0.0.1. */
export async function startUi(args: string[], io: Io): Promise<number> {
  const found = findDashboard(dirname(fileURLToPath(import.meta.url)), args.includes("--dev"));
  if (!found) {
    io.stderr("✖ Dashboard tidak ditemukan di paket ini. Pasang ulang: `npx @muhammadlim/vibeguard@latest ui`, atau jalankan dari clone repo (`pnpm build && pnpm start`).\n");
    return 3;
  }
  const rest = args.filter((a) => a !== "--dev");
  const child = spawn(process.execPath, [found.launcher, found.mode, ...rest], { stdio: "inherit", env: { ...process.env, ...found.env } });
  for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => child.kill(sig));
  return await new Promise<number>((res) => child.on("exit", (code) => res(code ?? 0)));
}
