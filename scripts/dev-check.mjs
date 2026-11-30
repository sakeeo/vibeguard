// Memastikan Docker + Compose tersedia sebelum `pnpm dev:up`, dengan pesan yang bisa dipahami.
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

/** @param {string[]} args */
const defaultExec = (args) =>
  execFileSync("docker", args, { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" });

/**
 * @param {(args: string[]) => string} execFn
 * @returns {{ ok: true } | { ok: false, message: string }}
 */
export function checkDocker(execFn = defaultExec) {
  try {
    execFn(["--version"]);
  } catch {
    return {
      ok: false,
      message:
        "Docker tidak ditemukan. Instal Docker Desktop/Engine lalu jalankan ulang pnpm dev:up.",
    };
  }
  try {
    execFn(["info"]);
  } catch {
    return {
      ok: false,
      message:
        "Perintah docker ada, tetapi daemon Docker tidak berjalan atau user ini tidak punya akses. Jalankan Docker lalu coba lagi.",
    };
  }
  try {
    execFn(["compose", "version"]);
  } catch {
    return { ok: false, message: "Docker Compose v2 tidak ditemukan. Instal plugin docker compose." };
  }
  return { ok: true };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const res = checkDocker();
  if (!res.ok) {
    console.error(`✖ ${res.message}`);
    process.exit(1);
  }
}
