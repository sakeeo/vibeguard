import postgres from "postgres";

export interface TableMeta {
  schema: string;
  name: string;
  rls: boolean;
  grants: { grantee: string; privilege: string }[];
}
export interface PolicyMeta {
  schema: string;
  table: string;
  name: string;
  permissive: boolean;
  roles: string[];
  cmd: "ALL" | "SELECT" | "INSERT" | "UPDATE" | "DELETE";
  qual: string | null;
  withCheck: string | null;
}
export interface BucketMeta {
  id: string;
  name: string;
  public: boolean;
}
export interface DbMetadata {
  schemas: string[];
  tables: TableMeta[];
  policies: PolicyMeta[];
  buckets: BucketMeta[];
  /** Bucket tidak terbaca (mis. role tanpa akses ke storage) → hasil parsial. */
  bucketsReadable: boolean;
  role: { name: string; superuser: boolean; bypassRls: boolean };
  serverVersion: string;
}

export class SupabaseConnectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SupabaseConnectionError";
  }
}

/**
 * Baca HANYA metadata katalog Postgres (RLS, policy, grant, bucket) dengan sesi read-only.
 * Tidak ada SELECT ke tabel milik pengguna (FR-12, SAD §5.2). Skema yang diperiksa = skema yang
 * diekspos PostgREST (default `public`).
 */
export async function collectMetadata(
  connectionString: string,
  opts: { schemas?: string[]; onQuery?: (q: string) => void; timeoutMs?: number } = {},
): Promise<DbMetadata> {
  const schemas = opts.schemas ?? ["public"];
  const sql = postgres(connectionString, {
    max: 1,
    connect_timeout: 10,
    idle_timeout: 5,
    onnotice: () => {},
    prepare: false,
    connection: { default_transaction_read_only: true, statement_timeout: opts.timeoutMs ?? 10_000, application_name: "vibeguard" },
    debug: opts.onQuery ? (_c, q) => opts.onQuery?.(q) : false,
  });
  try {
    return await sql.begin("read only", async (tx) => {
      const [role] = await tx<{ name: string; superuser: boolean; bypass_rls: boolean; version: string }[]>`
        select current_user as name, r.rolsuper as superuser, r.rolbypassrls as bypass_rls, current_setting('server_version') as version
        from pg_roles r where r.rolname = current_user`;
      const tables = await tx<{ schema: string; name: string; rls: boolean; grants: { grantee: string; privilege: string }[] }[]>`
        select n.nspname as schema, c.relname as name, c.relrowsecurity as rls,
          coalesce((select json_agg(json_build_object(
              'grantee', case when g.grantee = 0 then 'PUBLIC' else pg_get_userbyid(g.grantee) end,
              'privilege', g.privilege_type) order by g.privilege_type)
            from aclexplode(c.relacl) g), '[]'::json) as grants
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where c.relkind in ('r', 'p') and n.nspname = any(${schemas})
        order by 1, 2`;
      const policies = await tx<{ schema: string; table: string; name: string; permissive: string; roles: string[]; cmd: PolicyMeta["cmd"]; qual: string | null; with_check: string | null }[]>`
        select schemaname as schema, tablename as table, policyname as name, permissive, roles, cmd, qual, with_check
        from pg_policies where schemaname = any(${schemas}) order by 1, 2, 3`;
      let buckets: BucketMeta[] = [];
      let bucketsReadable = true;
      const [{ has_storage }] = (await tx`select to_regclass('storage.buckets') is not null as has_storage`) as unknown as [{ has_storage: boolean }];
      if (has_storage) {
        try {
          await tx`savepoint b`;
          buckets = await tx<BucketMeta[]>`select id, name, public from storage.buckets order by id`;
        } catch {
          await tx`rollback to savepoint b`;
          bucketsReadable = false;
        }
      }
      return {
        schemas,
        tables: tables.map((t) => ({ ...t, grants: t.grants })),
        policies: policies.map((p) => ({ schema: p.schema, table: p.table, name: p.name, permissive: p.permissive === "PERMISSIVE", roles: p.roles, cmd: p.cmd, qual: p.qual, withCheck: p.with_check })),
        buckets,
        bucketsReadable,
        role: { name: role?.name ?? "?", superuser: role?.superuser ?? false, bypassRls: role?.bypass_rls ?? false },
        serverVersion: role?.version ?? "?",
      };
    });
  } catch (err) {
    const code = (err as { code?: string }).code ?? "";
    // Pesan galat Postgres bisa memuat potongan connection string → jangan diteruskan mentah.
    const reason = code === "28P01" ? "username/password ditolak" : code === "ECONNREFUSED" ? "server tidak bisa dijangkau" : code === "3D000" ? "database tidak ada" : code || "galat koneksi";
    throw new SupabaseConnectionError(`Gagal terhubung ke database: ${reason}`);
  } finally {
    await sql.end({ timeout: 2 }).catch(() => undefined);
  }
}
