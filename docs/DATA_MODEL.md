# Data Model — VibeGuard (v2, SQLite)

| | |
| :--- | :--- |
| Status | Draf **v2.0**. Menggantikan model Postgres v1.0 (lihat riwayat git). |
| Basis data | SQLite, satu file `~/.vibeguard/vibeguard.db`, mode WAL, `PRAGMA foreign_keys = ON` (ADR-0013) |
| Acuan | ADR-0012, ADR-0013, ADR-0015, FR-08/11/12, NFR-05/06 |

## 1. Prinsip
1. **Satu pengguna.** Tidak ada tabel akun, sesi, paket, atau pembayaran.
2. **Isi data target tidak pernah disimpan** (FR-12). Secret selalu tersamar (FR-11).
3. **Kredensial pihak ketiga tidak disimpan di database.** Kredensial disimpan di keychain atau di file terenkripsi (ADR-0015). Database hanya menyimpan *referensi*-nya.
4. **ID memakai format prefiks + string acak**, seperti di v1. Skema JSON `Finding`/`ScanResult` tidak berubah.
5. **Waktu disimpan sebagai teks ISO-8601 UTC.** Kolom JSON disimpan sebagai `TEXT` yang divalidasi dengan `json_valid`.

## 2. Diagram
```mermaid
erDiagram
  targets ||--o{ scans : has
  targets ||--o{ connections : uses
  scans ||--o{ scan_tool_runs : has
  scans ||--o{ findings : has
  targets ||--o{ finding_triage : has
  rules ||--o{ findings : defines
  settings
  audit_log
```

## 3. Tabel
```sql
-- Target yang pernah dipindai (pengganti "projects")
create table targets (
  id           text primary key,                       -- tgt_…
  kind         text not null check (kind in ('url','repo','supabase')),
  value        text not null,                          -- URL tanpa query / path absolut repo / project ref
  label        text,
  created_at   text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  unique (kind, value)
);

-- Referensi kredensial (nilainya di keychain/file terenkripsi, ADR-0015)
create table connections (
  id           text primary key,                       -- con_…
  target_id    text references targets(id) on delete cascade,
  provider     text not null check (provider in ('supabase','llm')),
  method       text not null check (method in ('pat','pg_readonly','api_key')),
  secret_ref   text not null,                          -- mis. keychain:vibeguard/con_…
  hint         text,                                   -- tersamar, mis. "sbp_…a9f2"
  created_at   text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_used_at text
);

create table scans (
  id              text primary key,                    -- scn_…
  target_id       text not null references targets(id) on delete cascade,
  source          text not null check (source in ('ui','cli','mcp')),
  mode            text not null default 'passive' check (mode = 'passive'),
  status          text not null check (status in ('queued','running','completed','partial','failed')),
  consent_at      text,                                -- FR-23; wajib untuk kind='url'
  grade           text check (grade in ('A','B','C','D','E','F')),
  points          integer check (points between 0 and 100),
  formula_version text,
  rules_version   text not null,
  report_path     text,                                -- ~/.vibeguard/reports/…
  error_code      text,
  created_at      text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  started_at      text,
  completed_at    text,
  expires_at      text not null                        -- created_at + retensi (default 90 hari)
);
create index scans_target_created on scans (target_id, created_at desc);
create index scans_expires on scans (expires_at);
create index scans_status on scans (status);

create table scan_tool_runs (                          -- NFR-14
  scan_id      text not null references scans(id) on delete cascade,
  tool         text not null,
  version      text not null,
  status       text not null check (status in ('ok','failed','timeout','skipped')),
  duration_ms  integer,
  error_code   text,
  primary key (scan_id, tool)
);

create table rules (
  id           text primary key,                       -- VG-SUPA-001
  version      text not null,
  severity     text not null check (severity in ('critical','high','medium','low','info','variable')),
  owasp        text not null check (json_valid(owasp)),
  cwe          text not null check (json_valid(cwe)),
  enabled      integer not null default 1 check (enabled in (0,1))
);

create table findings (
  id              text primary key,                    -- fnd_…
  scan_id         text not null references scans(id) on delete cascade,
  rule_id         text not null references rules(id),
  fingerprint     text not null check (length(fingerprint) = 64),
  severity        text not null check (severity in ('critical','high','medium','low','info')),
  confidence      text not null check (confidence in ('confirmed','firm','tentative')),
  location        text not null check (json_valid(location)),
  evidence_masked text,                                -- FR-11
  vuln            text check (vuln is null or json_valid(vuln)),
  remediation     text not null check (json_valid(remediation)),
  explanation     text check (explanation is null or json_valid(explanation)),
  unique (scan_id, fingerprint)
);
create index findings_fingerprint on findings (fingerprint);

-- FR-08: status triase per target+fingerprint, bertahan antar-scan
create table finding_triage (
  target_id    text not null references targets(id) on delete cascade,
  fingerprint  text not null,
  rule_id      text not null,
  status       text not null check (status in ('not_an_issue','accepted_risk')),
  reason       text not null check (length(reason) between 5 and 1000),
  updated_at   text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  primary key (target_id, fingerprint)
);

create table settings (                                -- kunci-nilai sederhana
  key          text primary key,                       -- retention_days, locale, llm_enabled, …
  value        text not null
);

create table audit_log (                               -- NFR-06, append-only
  id           integer primary key autoincrement,
  at           text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  source       text not null check (source in ('ui','cli','mcp','system')),
  action       text not null,                          -- scan.create, scan.consent, connection.used, data.purge …
  target       text,
  detail       text check (detail is null or json_valid(detail))
);
create trigger audit_log_no_update before update on audit_log
  begin select raise(abort, 'audit_log is append-only'); end;
create trigger audit_log_no_delete before delete on audit_log
  when old.at > strftime('%Y-%m-%dT%H:%M:%fZ','now','-365 days')
  begin select raise(abort, 'audit_log is append-only'); end;
```

### Status temuan
Status temuan dihitung saat dibaca, tidak disimpan di tabel `findings`:
- `not_an_issue` / `accepted_risk`: kalau ada baris di `finding_triage` dengan pasangan `target_id` + `fingerprint` yang sama;
- `fixed`: kalau fingerprint ada di scan sebelumnya pada target yang sama, tetapi tidak muncul lagi di scan terbaru;
- `open`: kondisi selain dua di atas.

Dengan cara ini, satu tabel bisa melayani FR-08 dan pemindaian ulang.

## 4. Retensi
| Data | Masa simpan | Mekanisme |
| :--- | :--- | :--- |
| `scans`, `findings`, `scan_tool_runs`, berkas laporan | Default **90 hari**, diatur lewat `settings.retention_days` | Dibersihkan saat aplikasi dinyalakan dan setiap 24 jam selama berjalan. Hapus `scans` dengan `expires_at < now`, lalu hapus berkas di `report_path`. |
| `targets`, `finding_triage` | Sampai dihapus pengguna | Tombol "Hapus target" |
| `connections` + kredensial di keychain | Sampai dihapus pengguna | Hapus referensi dan entri keychain |
| `audit_log` | 365 hari | Dibersihkan bersama job retensi. Trigger hanya mengizinkan penghapusan baris berumur lebih dari 365 hari. |
| Semua data | — | "Hapus semua data" di Pengaturan, atau `vibeguard purge`, menghapus `~/.vibeguard/` |

## 5. Dihapus dari v1
Tabel berikut dihapus: `users`, `auth_identities`, `magic_link_tokens`, `sessions`, `api_tokens`, `guest_scans`, `subscriptions`, `payments`, dan `verifications`. Tabel `projects` diganti `targets`, `integrations` diganti `connections`, dan `finding_status_events` diganti `finding_triage`. Kolom `requester_ip_hash` juga dihapus.

## 6. Catatan untuk Software Engineering
- Migrasi Postgres Fase 1 perlu ditulis ulang untuk SQLite. Batasan `status`/`confidence`/`variable` yang diminta di Fase 1 sudah dimasukkan di sini.
- Masa simpan `audit_log` 365 hari adalah usulan SA. Di v1, keputusan ini masih terbuka.
