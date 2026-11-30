import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

export type Sql = postgres.Sql;

const ADMIN_URL = process.env["DATABASE_URL"] ?? "postgres://vibeguard:vibeguard@localhost:5432/vibeguard";
const MIGRATIONS = fileURLToPath(new URL("../migrations", import.meta.url));
const DEV_ROLES = fileURLToPath(new URL("../dev-roles.sql", import.meta.url));

export function urlFor(db: string, user?: { name: string; password: string }): string {
  const u = new URL(ADMIN_URL);
  u.pathname = `/${db}`;
  if (user) {
    u.username = user.name;
    u.password = user.password;
  }
  u.searchParams.set("sslmode", "disable"); // dev/test lokal; tanpa duplikasi kalau URL sudah punya query
  return u.toString();
}

/** Jalankan dbmate terhadap database tertentu. */
export function dbmate(db: string, ...args: string[]): string {
  return execFileSync(
    "npx",
    ["dbmate", "--no-dump-schema", "--migrations-dir", MIGRATIONS, "--url", urlFor(db), ...args],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
}

/**
 * Membuat database tes baru, menjalankan migrasi, lalu memberi dua koneksi:
 * `owner` (pemilik skema) dan `app` (role aplikasi `app_role`). Database dihapus setelahnya.
 */
export async function withTestDb(
  fn: (ctx: { owner: Sql; app: Sql; name: string }) => Promise<void>,
  opts: { migrate?: boolean } = {},
): Promise<void> {
  const name = `vibeguard_test_${randomBytes(4).toString("hex")}`;
  const admin = postgres(ADMIN_URL, { max: 1, onnotice: () => {} });
  await admin.unsafe(`create database ${name}`);
  let owner: Sql | undefined;
  let app: Sql | undefined;
  try {
    if (opts.migrate !== false) {
      dbmate(name, "up");
      owner = postgres(urlFor(name), { max: 2, onnotice: () => {} });
      await owner.unsafe(readFileSync(DEV_ROLES, "utf8"));
    } else {
      owner = postgres(urlFor(name), { max: 2, onnotice: () => {} });
    }
    app = postgres(urlFor(name, { name: "vibeguard_app", password: "vibeguard_app" }), { max: 2, onnotice: () => {} });
    await fn({ owner, app, name });
  } finally {
    await app?.end();
    await owner?.end();
    await admin.unsafe(`drop database if exists ${name} with (force)`);
    await admin.end();
  }
}
