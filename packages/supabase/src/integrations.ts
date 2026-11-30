import { newId } from "@vibeguard/core";
import type { Db } from "@vibeguard/db";
import { decryptSecret, encryptSecret, type LocalKey } from "./crypto.js";
import { collectMetadata } from "./metadata.js";

export interface IntegrationRow {
  id: string;
  external_ref: string;
  created_at: string;
  revoked_at: string | null;
}

/** Ringkas connection string tanpa password/kredensial: user@host:port/db. */
export function describeConnection(connectionString: string): string {
  let u: URL;
  try {
    u = new URL(connectionString);
  } catch {
    throw new Error("Connection string tidak valid. Format: postgresql://user:password@host:port/database");
  }
  if (u.protocol !== "postgres:" && u.protocol !== "postgresql:") throw new Error("Connection string harus diawali postgresql://");
  return `${decodeURIComponent(u.username)}@${u.hostname}${u.port ? `:${u.port}` : ""}${u.pathname}`;
}

/**
 * Simpan koneksi database Supabase MILIK PENGGUNA SENDIRI (ADR-0015), terenkripsi.
 * Koneksi diuji dulu; role superuser/bypassrls diberi peringatan (sarankan role pembaca).
 */
export async function addIntegration(
  db: Db,
  key: LocalKey,
  connectionString: string,
): Promise<{ id: string; ref: string; warning?: string }> {
  const ref = describeConnection(connectionString);
  const meta = await collectMetadata(connectionString);
  const box = encryptSecret(connectionString, key);
  const id = newId("int");
  db.transaction(() => {
    db.prepare(
      `insert into integrations (id, provider, external_ref, auth_type, secret_ct, iv, auth_tag, key_id)
       values (?, 'supabase', ?, 'connection_string', ?, ?, ?, ?)`,
    ).run(id, ref, box.ciphertext, box.iv, box.authTag, box.keyId);
    db.prepare("insert into audit_log (action, target, scope) values ('integration.create', ?, ?)").run(ref, JSON.stringify({ integrationId: id }));
  })();
  const warning =
    meta.role.superuser || meta.role.bypassRls
      ? "Role ini superuser/bypass RLS. Untuk keamanan, buat role pembaca khusus tanpa hak tabel (VibeGuard hanya membaca katalog)."
      : undefined;
  return { id, ref, ...(warning ? { warning } : {}) };
}

export function listIntegrations(db: Db): IntegrationRow[] {
  return db.prepare("select id, external_ref, created_at, revoked_at from integrations where provider = 'supabase' order by created_at desc").all() as IntegrationRow[];
}

/** Ambil connection string untuk dipakai (dicatat di log audit, NFR-06). */
export function useIntegration(db: Db, key: LocalKey, id: string, purpose: string): { connectionString: string; ref: string } {
  const row = db
    .prepare("select external_ref, secret_ct, iv, auth_tag, key_id, revoked_at from integrations where id = ?")
    .get(id) as { external_ref: string; secret_ct: Buffer; iv: Buffer; auth_tag: Buffer; key_id: string; revoked_at: string | null } | undefined;
  if (!row || row.revoked_at) throw new Error("Integrasi tidak ditemukan atau sudah dicabut");
  const connectionString = decryptSecret({ ciphertext: row.secret_ct, iv: row.iv, authTag: row.auth_tag, keyId: row.key_id }, key);
  db.prepare("insert into audit_log (action, target, scope) values ('integration.token_used', ?, ?)").run(row.external_ref, JSON.stringify({ integrationId: id, purpose }));
  return { connectionString, ref: row.external_ref };
}

/** Cabut: ciphertext dihapus permanen; baris disimpan sebagai jejak (revoked_at). */
export function revokeIntegration(db: Db, id: string): void {
  db.transaction(() => {
    const res = db
      .prepare("update integrations set secret_ct = x'', iv = x'', auth_tag = x'', revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') where id = ? and revoked_at is null")
      .run(id);
    if (res.changes === 0) throw new Error("Integrasi tidak ditemukan atau sudah dicabut");
    db.prepare("insert into audit_log (action, target, scope) values ('integration.revoke', ?, ?)").run(id, JSON.stringify({ integrationId: id }));
  })();
}
