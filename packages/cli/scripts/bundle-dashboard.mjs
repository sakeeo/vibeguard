// Sertakan dashboard lokal (Next.js standalone) di paket npm supaya `npx @muhammadlim/vibeguard ui` jalan tanpa clone.
//
// Standalone hasil pnpm berisi symlink (.pnpm/…) yang tidak ikut ke tarball npm, jadi node_modules diratakan:
// satu folder per paket. Dilewati:
//  - sharp/@img: biner per-platform untuk optimasi gambar, tidak dipakai (images.unoptimized);
//  - playwright-core & undici: sudah menjadi dependensi CLI, di-resolve dari node_modules induk.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const cliDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const root = join(cliDir, "..", "..");
const webDir = join(root, "apps", "web");
const out = join(cliDir, "dashboard");
const SKIP = new Set(["sharp", "playwright-core", "undici", "@napi-rs/keyring", "better-sqlite3"]);
const skip = (name) => SKIP.has(name) || name.startsWith("@img/");

if (process.env.VIBEGUARD_SKIP_DASHBOARD_BUILD !== "1") {
  execFileSync("pnpm", ["--filter", "@vibeguard/web", "build"], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, VIBEGUARD_STANDALONE: "1", VIBEGUARD_DATA_DIR: join(cliDir, ".build-data"), VIBEGUARD_NO_WORKER: "1" },
  });
  rmSync(join(cliDir, ".build-data"), { recursive: true, force: true });
}

const standalone = join(webDir, ".next", "standalone");
if (!existsSync(join(standalone, "apps", "web", "server.js"))) throw new Error("Build standalone tidak ditemukan");

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "apps", "web"), { recursive: true });

// Server + hasil build (tanpa node_modules ber-symlink milik apps/web).
for (const entry of readdirSync(join(standalone, "apps", "web"))) {
  if (entry === "node_modules") continue;
  cpSync(join(standalone, "apps", "web", entry), join(out, "apps", "web", entry), { recursive: true, dereference: true });
}
cpSync(join(webDir, ".next", "static"), join(out, "apps", "web", ".next", "static"), { recursive: true });
if (existsSync(join(webDir, "public"))) cpSync(join(webDir, "public"), join(out, "apps", "web", "public"), { recursive: true });
cpSync(join(webDir, "scripts", "start.mjs"), join(out, "start.mjs"));
cpSync(join(root, "corpus"), join(out, "corpus"), { recursive: true });

// Ratakan .pnpm/<pkg@ver>/node_modules/<nama> → dashboard/node_modules/<nama>.
const store = join(standalone, "node_modules", ".pnpm");
const seen = new Map();
for (const dir of readdirSync(store)) {
  const nm = join(store, dir, "node_modules");
  if (!existsSync(nm)) continue;
  const names = readdirSync(nm).flatMap((n) => (n.startsWith("@") ? readdirSync(join(nm, n)).map((s) => `${n}/${s}`) : [n]));
  for (const name of names) {
    const src = join(nm, name);
    // Hanya paket "pemilik" folder ini (bukan symlink ke dependensinya), dan hanya yang benar-benar dilacak Next.
    if (!statSync(src).isDirectory() || !existsSync(join(src, "package.json"))) continue;
    if (!dir.startsWith(name.replace("/", "+") + "@")) continue;
    if (skip(name)) continue;
    const version = JSON.parse(readFileSync(join(src, "package.json"), "utf8")).version;
    if (seen.has(name) && seen.get(name) !== version) throw new Error(`Versi ganda ${name}: ${seen.get(name)} dan ${version}`);
    seen.set(name, version);
    cpSync(src, join(out, "node_modules", name), { recursive: true, dereference: true });
  }
}
console.log(`✔ dashboard/ (${seen.size} paket: ${[...seen.keys()].sort().join(", ")})`);
