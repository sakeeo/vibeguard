import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Io } from "./cli.js";

/** Jalankan dashboard lokal. Saat ini tersedia dari clone repo (apps/web); paket npm menyusul (Fase 7). */
export async function startUi(args: string[], io: Io): Promise<number> {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    const launcher = join(dir, "apps", "web", "scripts", "start.mjs");
    if (existsSync(launcher)) {
      const child = spawn(process.execPath, [launcher, args.includes("--dev") ? "dev" : "start", ...args.filter((a) => a !== "--dev")], { stdio: "inherit" });
      return await new Promise<number>((res) => child.on("exit", (code) => res(code ?? 0)));
    }
    dir = dirname(dir);
  }
  io.stderr("✖ Dashboard belum tersedia dari paket ini. Clone repo lalu jalankan `pnpm build && pnpm start` (lihat README).\n");
  return 3;
}
