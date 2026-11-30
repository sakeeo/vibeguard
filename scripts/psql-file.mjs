// Menjalankan file SQL ke DATABASE_URL tanpa butuh psql terpasang.
import { readFileSync } from "node:fs";
import postgres from "postgres";

const file = process.argv[2];
const url = process.env.DATABASE_URL;
if (!file || !url) {
  console.error("Pakai: DATABASE_URL=... node scripts/psql-file.mjs <file.sql>");
  process.exit(3);
}
const sql = postgres(url, { max: 1, onnotice: () => {} });
try {
  await sql.unsafe(readFileSync(file, "utf8"));
  console.log(`✔ ${file}`);
} finally {
  await sql.end();
}
