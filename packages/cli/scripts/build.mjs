// Bundle CLI menjadi satu file ESM (Node 22) supaya bisa dijalankan tanpa TypeScript/toolchain.
import { build } from "esbuild";

await build({
  entryPoints: ["src/main.ts"],
  outfile: "dist/vibeguard.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  sourcemap: false,
  legalComments: "linked",
  // Modul berat/native tetap dari node_modules.
  external: ["playwright-core", "undici", "better-sqlite3", "postgres", "@napi-rs/keyring"],
  banner: { js: "import { createRequire as __vgCreateRequire } from 'node:module'; const require = __vgCreateRequire(import.meta.url);" },
  logLevel: "warning",
});
console.log("✔ dist/vibeguard.mjs");
