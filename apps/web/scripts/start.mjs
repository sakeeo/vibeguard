#!/usr/bin/env node
// Menjalankan dashboard lokal VibeGuard: menyiapkan token lokal, lalu Next.js di 127.0.0.1.
// Pakai: node scripts/start.mjs [dev|start] [--host 127.0.0.1] [--port 4317]
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Muat .env dari root repo (pengaturan LLM dll.) hanya bila berjalan dari clone repo.
// Variabel yang sudah ada di environment tidak ditimpa.
const scriptDir = dirname(fileURLToPath(import.meta.url));
const rootEnv = join(scriptDir, "..", "..", "..", ".env");
if (existsSync(join(scriptDir, "..", "..", "..", "pnpm-workspace.yaml")) && existsSync(rootEnv)) process.loadEnvFile(rootEnv);

// T31: file baru (database, cache, laporan) hanya untuk pemilik.
process.umask(0o077);

const args = process.argv.slice(2);
const mode = args[0] === "start" ? "start" : args[0] === "standalone" ? "standalone" : "dev";
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const host = opt("host", process.env.VIBEGUARD_HOST || "127.0.0.1");
const port = Number(opt("port", process.env.VIBEGUARD_PORT || 4317));
const dataDir = process.env.VIBEGUARD_DATA_DIR || join(homedir(), ".vibeguard");
mkdirSync(dataDir, { recursive: true, mode: 0o700 });
// Dari paket npm tidak ada root repo: pengaturan (mis. LLM_*) bisa ditaruh di <folder data>/.env.
const dataEnv = join(dataDir, ".env");
if (existsSync(dataEnv)) process.loadEnvFile(dataEnv);

const tokenFile = join(dataDir, "local-token");
if (!existsSync(tokenFile)) writeFileSync(tokenFile, randomBytes(32).toString("hex"), { mode: 0o600 });
chmodSync(tokenFile, 0o600);
const token = readFileSync(tokenFile, "utf8").trim();

const loopback = ["127.0.0.1", "localhost", "::1"].includes(host);
if (!loopback) {
  console.warn(`\n⚠️  PERINGATAN: dashboard dibuka di ${host}. Siapa pun di jaringan yang tahu token bisa memakai VibeGuard Anda.`);
  console.warn("   Gunakan hanya di jaringan tepercaya. Default yang aman: 127.0.0.1.\n");
}

const webDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const nextBin = join(webDir, "node_modules", ".bin", process.platform === "win32" ? "next.cmd" : "next");
const nextArgs = [mode, ...(mode === "dev" ? ["--webpack"] : []), "-H", host, "-p", String(port)];
// Mode standalone (Docker): server.js hasil `output: "standalone"`, tanpa node_modules penuh.
const standaloneServer = process.env.VIBEGUARD_STANDALONE_SERVER || join(webDir, ".next", "standalone", "apps", "web", "server.js");
const env = {
  ...process.env,
  VIBEGUARD_DATA_DIR: dataDir,
  VIBEGUARD_LOCAL_TOKEN: token,
  VIBEGUARD_PORT: String(port),
  ...(loopback ? {} : { VIBEGUARD_EXTRA_HOSTS: `${host}:${port}` }),
};
const urlHost = host === "::1" ? "[::1]" : host === "0.0.0.0" ? "127.0.0.1" : host;
console.log(`\n◆ VibeGuard lokal — buka: http://${urlHost}:${port}/?token=${token}`);
console.log(`  Data: ${dataDir} · tekan Ctrl+C untuk berhenti\n`);
const child =
  mode === "standalone"
    ? spawn(process.execPath, [standaloneServer], { cwd: dirname(standaloneServer), env: { ...env, HOSTNAME: host, PORT: String(port) }, stdio: "inherit" })
    : spawn(nextBin, nextArgs, { cwd: webDir, env, stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
