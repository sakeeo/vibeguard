# Data Model — VibeGuard (MVP)

| | |
| :--- | :--- |
| Status | Draf v1.0 |
| Basis data | PostgreSQL (dev: server lokal) |
| Acuan | [SAD.md](SAD.md), [INTERFACE_CONTRACT.md](INTERFACE_CONTRACT.md), NFR-05/06, FR-11/12 |

## 1. Prinsip
1. **Isi data target tidak pernah disimpan.** Ini mencakup body respons, baris tabel, dan isi file pengguna (FR-12).
2. **Secret hanya disimpan dalam bentuk tersamarkan** (FR-11).
3. **Token pihak ketiga dienkripsi** dengan envelope encryption (ADR-0005). Di database, token hanya ada sebagai `ciphertext`, `iv`, dan `wrapped_dek`.
4. **Data scan dihapus otomatis setelah 90 hari.** Akun dan tagihan mengikuti masa simpan masing-masing (lihat §4).
5. **Format ID:** prefiks + string acak 20 karakter, misalnya `scn_…`. ID tidak boleh bisa ditebak (T10).

## 2. Diagram
```mermaid
erDiagram
  users ||--o{ auth_identities : has
  users ||--o{ sessions : has
  users ||--o{ projects : owns
  users ||--o| subscriptions : has
  projects ||--o{ verifications : has
  projects ||--o{ integrations : has
  projects ||--o{ scans : has
  scans ||--o{ scan_tool_runs : has
  scans ||--o{ findings : has
  findings ||--o{ finding_status_events : has
  users ||--o{ audit_log : acts
  subscriptions ||--o{ payments : has
  guest_scans }o--|| scans : wraps
  rules ||--o{ findings : defines
```

## 3. Tabel

### Akun dan autentikasi
```sql
create table users (
  id            text primary key,              -- usr_…
  email         citext unique not null,
  email_verified_at timestamptz,
  locale        text not null default 'id',
  plan          text not null default 'free' check (plan in ('free','builder','pro','agency')),
  created_at    timestamptz not null default now(),
  deleted_at    timestamptz                    -- soft delete, dibersihkan 30 hari
);

create table auth_identities (                 -- ADR-0009
  id            text primary key,
  user_id       text not null references users(id) on delete cascade,
  provider      text not null check (provider in ('email','google','github')),
  provider_uid  text not null,
  created_at    timestamptz not null default now(),
  unique (provider, provider_uid)
);

create table magic_link_tokens (
  token_hash    bytea primary key,             -- sha256; token mentah tidak disimpan
  email         citext not null,
  expires_at    timestamptz not null,          -- +15 menit
  used_at       timestamptz
);

create table sessions (
  id_hash       bytea primary key,
  user_id       text not null references users(id) on delete cascade,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null,
  revoked_at    timestamptz,
  ip            inet, user_agent text
);

create table api_tokens (                      -- CLI & MCP
  id            text primary key,
  user_id       text not null references users(id) on delete cascade,
  token_hash    bytea unique not null,
  audience      text not null check (audience in ('cli','mcp')),
  last_used_at  timestamptz,
  expires_at    timestamptz,
  revoked_at    timestamptz
);
```

### Proyek, verifikasi, integrasi
```sql
create table projects (
  id            text primary key,
  owner_id      text not null references users(id) on delete cascade,
  name          text not null,
  url           text not null,
  created_at    timestamptz not null default now()
);

create table verifications (                   -- FR-20
  id            text primary key,
  project_id    text not null references projects(id) on delete cascade,
  method        text not null check (method in ('well_known','supabase_oauth')),
  token_hash    bytea not null,
  status        text not null check (status in ('pending','verified','expired','failed')),
  verified_at   timestamptz,
  expires_at    timestamptz not null
);

create table integrations (                    -- ADR-0005, ADR-0011
  id            text primary key,
  project_id    text not null references projects(id) on delete cascade,
  provider      text not null check (provider in ('supabase')),
  external_ref  text not null,                 -- supabase project ref
  scopes        text[] not null,
  access_ct     bytea not null, refresh_ct bytea,
  iv            bytea not null, wrapped_dek bytea not null, kek_id text not null,
  token_expires_at timestamptz,
  status        text not null check (status in ('active','revoked','error')),
  created_at    timestamptz not null default now(),
  revoked_at    timestamptz
);
```

### Scan dan temuan
```sql
create table scans (
  id            text primary key,
  project_id    text references projects(id) on delete cascade,
  user_id       text references users(id) on delete set null,   -- null = anonim
  target_type   text not null check (target_type in ('url','repo','supabase')),
  target_value  text not null,                 -- URL / nama repo; tanpa query string
  source        text not null check (source in ('web','cli_upload','mcp','api')),
  status        text not null check (status in ('queued','running','completed','partial','failed')),
  grade         char(1), points smallint,
  formula_version text,
  rules_version text not null,
  requester_ip_hash bytea,                     -- untuk rate limit/abuse, bukan IP mentah
  created_at    timestamptz not null default now(),
  started_at    timestamptz, completed_at timestamptz,
  expires_at    timestamptz not null default now() + interval '90 days'
);
create index on scans (expires_at);
create index on scans (project_id, created_at desc);

create table guest_scans (                     -- akses anonim (FR-21)
  scan_id       text primary key references scans(id) on delete cascade,
  guest_token_hash bytea not null,
  unlocked_email citext                         -- diisi setelah email diverifikasi
);

create table scan_tool_runs (                  -- NFR-14
  scan_id       text references scans(id) on delete cascade,
  tool          text not null,
  version       text not null,
  status        text not null check (status in ('ok','failed','timeout','skipped')),
  duration_ms   integer,
  error_code    text,                          -- tanpa pesan mentah dari target
  primary key (scan_id, tool)
);

create table rules (
  id            text primary key,              -- VG-SUPA-001
  version       text not null,
  severity      text not null,
  owasp         text[] not null, cwe text[] not null,
  enabled       boolean not null default true
);

create table findings (
  id            text primary key,
  scan_id       text not null references scans(id) on delete cascade,
  rule_id       text not null references rules(id),
  fingerprint   char(64) not null,
  severity      text not null,
  confidence    text not null,
  location      jsonb not null,
  evidence_masked text,                        -- FR-11
  vuln          jsonb,                         -- cvss4, epss, kev
  explanation   jsonb,
  status        text not null default 'open',
  unique (scan_id, fingerprint)
);
create index on findings (fingerprint);

create table finding_status_events (           -- FR-08; disimpan per proyek
  id            bigserial primary key,
  project_id    text not null references projects(id) on delete cascade,
  fingerprint   char(64) not null,
  rule_id       text not null,
  status        text not null check (status in ('open','not_an_issue','accepted_risk')),
  reason        text not null,
  user_id       text references users(id) on delete set null,
  created_at    timestamptz not null default now()
);
```

Status "bukan masalah" disimpan per **proyek + fingerprint**, bukan per scan, supaya penanda itu tetap berlaku saat scan diulang.

### Bisnis dan audit
```sql
create table subscriptions (
  id            text primary key,
  user_id       text unique not null references users(id),
  plan          text not null,
  status        text not null check (status in ('active','past_due','canceled')),
  current_period_end timestamptz not null
);

create table payments (                        -- ADR-0010
  id            text primary key,
  subscription_id text references subscriptions(id),
  doku_invoice  text unique not null,          -- kunci idempotensi
  amount_idr    bigint not null,
  status        text not null,
  raw_event_hash bytea not null,
  created_at    timestamptz not null default now()
);

create table audit_log (                       -- NFR-06, append-only
  id            bigserial primary key,
  at            timestamptz not null default now(),
  actor_user_id text,
  actor_type    text not null check (actor_type in ('user','system','worker')),
  action        text not null,                 -- scan.create, integration.token_used, …
  target        text,
  scope         jsonb,
  ip_hash       bytea
);
revoke update, delete on audit_log from app_role;
```

## 4. Retensi
| Data | Masa simpan | Mekanisme |
| :--- | :--- | :--- |
| `scans`, `findings`, `scan_tool_runs`, `guest_scans` | **90 hari** sejak dibuat | Job harian `delete from scans where expires_at < now()`, dengan cascade |
| Berkas PDF/SARIF di object storage | 90 hari | Aturan lifecycle bucket, ditambah penghapusan saat baris scan dihapus |
| `finding_status_events` | Selama proyek ada | Dihapus bersama proyek |
| `integrations` | Sampai dicabut | Dicabut: ciphertext dihapus dan token di-*revoke* di Supabase |
| `magic_link_tokens`, `sessions` kedaluwarsa | 7 hari setelah kedaluwarsa | Job harian |
| `users` (dihapus) | 30 hari setelah `deleted_at` | Hard delete beserta seluruh data terkait |
| `audit_log` | 1 tahun (usulan, perlu keputusan) | Partisi bulanan, hapus partisi lama |
| `payments` | Sesuai kewajiban pajak (belum dicek) | Tidak ikut job 90 hari |

Hal terbuka: masa simpan `audit_log` dan `payments` perlu dikonfirmasi ke aturan pajak dan UU PDP.
