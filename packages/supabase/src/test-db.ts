import { execFileSync } from "node:child_process";
import postgres from "postgres";

/** Postgres sungguhan di Docker untuk tes (mirip Supabase: role anon/authenticated, skema storage). */
export interface TestPg {
  adminUrl: string;
  readerUrl: string;
  stop(): void;
}

export const SUPABASE_LIKE_SETUP = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create role vibeguard_reader login password 'reader-pass';
-- tabel tanpa RLS, dibaca anon (Kritis)
create table public.profiles (id int primary key, email text);
grant select, insert on public.profiles to anon, authenticated;
insert into public.profiles values (1, 'rahasia@example.com');
-- RLS aktif + policy terbuka untuk anon (select) dan update untuk authenticated
create table public.posts (id int primary key, body text, user_id uuid);
alter table public.posts enable row level security;
grant select, update on public.posts to anon, authenticated;
create policy "semua boleh baca" on public.posts for select to anon using (true);
create policy "semua boleh ubah" on public.posts for update to authenticated using (true) with check (true);
-- RLS aktif + policy benar (aman)
create table public.notes (id int primary key, user_id uuid);
alter table public.notes enable row level security;
grant select on public.notes to authenticated;
create policy "pemilik" on public.notes for select to authenticated using (user_id = '00000000-0000-0000-0000-000000000000'::uuid);
-- TRUNCATE ke anon (melewati RLS)
create table public.orders (id int primary key);
alter table public.orders enable row level security;
grant truncate on public.orders to anon;
-- tabel tanpa RLS tapi tanpa grant ke anon/authenticated (Sedang)
create table public.internal_jobs (id int primary key);
-- skema privat (tidak diekspos API): diabaikan
create schema private; create table private.secrets (id int primary key);
-- storage mirip Supabase
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean default false);
insert into storage.buckets values ('avatars','avatars',true), ('invoices','invoices',true), ('ktp-private','ktp-private',false);
grant usage on schema storage to vibeguard_reader; grant select on storage.buckets to vibeguard_reader;
`;

export async function startTestPostgres(): Promise<TestPg> {
  const name = `vg-pg-test-${process.pid}-${Date.now()}`;
  execFileSync("docker", ["run", "-d", "--rm", "--name", name, "-e", "POSTGRES_PASSWORD=admin", "-p", "127.0.0.1::5432", "postgres:16-alpine"], { stdio: "ignore" });
  const port = execFileSync("docker", ["port", name, "5432/tcp"], { encoding: "utf8" }).trim().split(":").pop();
  const adminUrl = `postgres://postgres:admin@127.0.0.1:${port}/postgres`;
  const deadline = Date.now() + 60_000;
  for (;;) {
    const sql = postgres(adminUrl, { max: 1, onnotice: () => {}, connect_timeout: 2 });
    try {
      await sql`select 1`;
      await sql.unsafe(SUPABASE_LIKE_SETUP);
      await sql.end();
      break;
    } catch (err) {
      await sql.end().catch(() => undefined);
      if (Date.now() > deadline) throw err;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  return {
    adminUrl,
    readerUrl: `postgres://vibeguard_reader:reader-pass@127.0.0.1:${port}/postgres`,
    stop: () => execFileSync("docker", ["rm", "-f", name], { stdio: "ignore" }),
  };
}
