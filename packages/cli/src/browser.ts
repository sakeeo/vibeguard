import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

export const BROWSER_HINT = "Chromium untuk scan URL belum terpasang. Jalankan sekali: `npx @muhammadlim/vibeguard install-browser`";

/** Pesan Playwright saat biner browser belum diunduh. */
export function isBrowserMissing(err: unknown): boolean {
  return /Executable doesn't exist|playwright[^\n]*install/i.test(String((err as Error)?.message ?? err));
}

/** Pasang chromium-headless-shell dengan versi playwright-core yang sama dengan yang dipakai VibeGuard. */
export async function installBrowser(withDeps: boolean): Promise<number> {
  const req = createRequire(import.meta.url);
  const cli = join(dirname(req.resolve("playwright-core/package.json")), "cli.js");
  const child = spawn(process.execPath, [cli, "install", ...(withDeps ? ["--with-deps"] : []), "chromium-headless-shell"], { stdio: "inherit" });
  return await new Promise<number>((res) => child.on("exit", (code) => res(code ?? 1)));
}
