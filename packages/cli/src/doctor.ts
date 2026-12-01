import { existsSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { inspectLocalKey } from "@vibeguard/supabase/crypto";
import { VERSION } from "./output.js";
import type { Io } from "./cli.js";

const req = createRequire(import.meta.url);

/**
 * Folder chromium-headless-shell untuk revisi yang sama dengan Chromium lengkap.
 * `executablePath()` menunjuk Chromium lengkap (`…/chromium-<rev>/…`), padahal `install-browser`
 * dan mode headless memakai `…/chromium_headless_shell-<rev>/`.
 */
export function headlessShellDir(fullExecutablePath: string): string | undefined {
  const m = /^(.*[\\/])chromium-(\d+)[\\/]/.exec(fullExecutablePath);
  return m ? `${m[1]}chromium_headless_shell-${m[2]}` : undefined;
}

/** Apakah Chromium untuk scan URL sudah terunduh (tanpa membuka browser). */
export function chromiumInstalled(): boolean {
  try {
    const { chromium } = req("playwright-core") as { chromium: { executablePath(): string } };
    const full = chromium.executablePath();
    const shell = headlessShellDir(full);
    return existsSync(full) || (shell !== undefined && existsSync(shell));
  } catch {
    return false;
  }
}

/** `vibeguard doctor`: status kunci, Chromium, versi, dan izin folder data (FR-28). */
export async function doctor(io: Io): Promise<number> {
  const dataDir = io.env["VIBEGUARD_DATA_DIR"] || join(homedir(), ".vibeguard");
  const exists = existsSync(dataDir);
  const key = inspectLocalKey(dataDir, io.env);
  const chromium = chromiumInstalled();

  io.stdout(`◆ VibeGuard ${VERSION}\n`);
  io.stdout(`  Folder data   : ${exists ? dataDir : `${dataDir} (belum dibuat)`}\n`);
  if (exists) {
    const mode = statSync(dataDir).mode & 0o777;
    const private_ = (mode & 0o077) === 0;
    io.stdout(`  Izin folder   : ${mode.toString(8)} ${private_ ? "(hanya pemilik)" : "⚠️  bisa dibaca pengguna lain"}\n`);
  }
  io.stdout(`  Kunci kredensial: ${keyLabel(key.source)}${key.warning ? ` — ⚠️  ${key.warning}` : ""}\n`);
  io.stdout(`  Keychain OS   : ${key.keychain ? "tersedia" : "tidak tersedia (memakai file)"}\n`);
  io.stdout(`  Chromium      : ${chromium ? "terpasang" : "belum — jalankan `npx @muhammadlim/vibeguard install-browser` untuk scan URL"}\n`);

  const problems = !chromium || key.source === "file" || (exists && (statSync(dataDir).mode & 0o077) !== 0);
  return problems ? 1 : 0;
}

function keyLabel(source: ReturnType<typeof inspectLocalKey>["source"]): string {
  switch (source) {
    case "env":
      return "VIBEGUARD_SECRET_KEY (env)";
    case "keychain":
      return "keychain OS";
    case "file":
      return "file secret.key";
    default:
      return "belum dibuat (dibuat saat pertama dipakai)";
  }
}
