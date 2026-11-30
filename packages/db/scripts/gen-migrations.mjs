// Embed migrasi SQL ke modul TS supaya tetap tersedia saat kode di-bundle (Next.js) atau dipaketkan.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const dir = new URL("../migrations/", import.meta.url);
const files = readdirSync(dir).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
const entries = files.map((f) => `  { version: ${JSON.stringify(f.replace(/\.sql$/, ""))}, sql: ${JSON.stringify(readFileSync(new URL(f, dir), "utf8"))} },`);
const out = `// FILE HASIL GENERATE — jangan diubah manual. Sumber: packages/db/migrations/*.sql (pnpm --filter @vibeguard/db gen:migrations)\nexport const MIGRATIONS: { version: string; sql: string }[] = [\n${entries.join("\n")}\n];\n`;
writeFileSync(new URL("../src/migrations.gen.ts", import.meta.url), out);
console.log(`✔ ${files.length} migrasi di-embed`);
