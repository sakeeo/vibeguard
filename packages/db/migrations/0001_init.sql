-- Skema lokal VibeGuard (satu pengguna, SQLite). Tanpa akun, paket, atau tagihan.
-- Waktu disimpan sebagai teks ISO-8601 UTC.

CREATE TABLE projects (
  id         TEXT PRIMARY KEY,                                  -- prj_…
  name       TEXT NOT NULL,
  url        TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE scans (
  id              TEXT PRIMARY KEY,                             -- scn_…
  project_id      TEXT REFERENCES projects(id) ON DELETE CASCADE,
  target_type     TEXT NOT NULL CHECK (target_type IN ('url','repo','supabase')),
  target_value    TEXT NOT NULL,                                -- tanpa query string
  source          TEXT NOT NULL DEFAULT 'web' CHECK (source IN ('web','cli','mcp')),
  status          TEXT NOT NULL CHECK (status IN ('queued','running','completed','partial','failed')),
  grade           TEXT CHECK (grade IN ('A','B','C','D','E','F')),
  points          INTEGER CHECK (points BETWEEN 0 AND 100),
  formula_version TEXT,
  rules_version   TEXT NOT NULL,
  error_code      TEXT,                                         -- tanpa pesan mentah dari target
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  started_at      TEXT,
  completed_at    TEXT,
  expires_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now','+90 days'))
);
CREATE INDEX scans_expires_idx ON scans (expires_at);
CREATE INDEX scans_project_created_idx ON scans (project_id, created_at DESC);

CREATE TABLE scan_tool_runs (                                   -- NFR-14
  scan_id     TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
  tool        TEXT NOT NULL,
  version     TEXT NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('ok','failed','timeout','skipped')),
  duration_ms INTEGER,
  error_code  TEXT,
  PRIMARY KEY (scan_id, tool)
);

CREATE TABLE rules (
  id       TEXT PRIMARY KEY,                                    -- VG-SUPA-001
  version  TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('critical','high','medium','low','info','variable')),
  owasp    TEXT NOT NULL CHECK (json_valid(owasp)),             -- array JSON
  cwe      TEXT NOT NULL CHECK (json_valid(cwe)),
  enabled  INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1))
);

CREATE TABLE findings (
  id              TEXT PRIMARY KEY,                             -- fnd_…
  scan_id         TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
  rule_id         TEXT NOT NULL REFERENCES rules(id),
  fingerprint     TEXT NOT NULL CHECK (length(fingerprint) = 64),
  severity        TEXT NOT NULL CHECK (severity IN ('critical','high','medium','low','info')),
  confidence      TEXT NOT NULL CHECK (confidence IN ('confirmed','firm','tentative')),
  location        TEXT NOT NULL CHECK (json_valid(location)),
  evidence_masked TEXT,                                         -- FR-11: selalu tersamarkan
  vuln            TEXT CHECK (vuln IS NULL OR json_valid(vuln)),
  explanation     TEXT CHECK (explanation IS NULL OR json_valid(explanation)),
  status          TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','fixed','not_an_issue','accepted_risk')),
  UNIQUE (scan_id, fingerprint)
);
CREATE INDEX findings_fingerprint_idx ON findings (fingerprint);

-- FR-08: tanda "bukan masalah"/"risiko diterima" berlaku per target + fingerprint,
-- supaya tetap berlaku saat scan diulang.
CREATE TABLE finding_marks (
  target_value TEXT NOT NULL,
  fingerprint  TEXT NOT NULL CHECK (length(fingerprint) = 64),
  rule_id      TEXT NOT NULL,
  status       TEXT NOT NULL CHECK (status IN ('open','not_an_issue','accepted_risk')),
  reason       TEXT NOT NULL CHECK (length(reason) BETWEEN 1 AND 1000),
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (target_value, fingerprint)
);

-- Integrasi Supabase milik pengguna sendiri (token akses / connection string), terenkripsi
-- dengan kunci lokal (AES-256-GCM). Nilai mentah tidak pernah disimpan.
CREATE TABLE integrations (
  id           TEXT PRIMARY KEY,                                -- int_…
  project_id   TEXT REFERENCES projects(id) ON DELETE CASCADE,
  provider     TEXT NOT NULL CHECK (provider IN ('supabase')),
  external_ref TEXT NOT NULL,                                   -- supabase project ref
  auth_type    TEXT NOT NULL CHECK (auth_type IN ('access_token','connection_string')),
  secret_ct    BLOB NOT NULL,
  iv           BLOB NOT NULL,
  auth_tag     BLOB NOT NULL,
  key_id       TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  revoked_at   TEXT
);

-- NFR-06: log akses berbasis token & scan. Append-only lewat trigger.
CREATE TABLE audit_log (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  action TEXT NOT NULL,                                         -- scan.create, integration.token_used, …
  target TEXT,
  scope  TEXT CHECK (scope IS NULL OR json_valid(scope))
);
CREATE TRIGGER audit_log_no_update BEFORE UPDATE ON audit_log
BEGIN SELECT RAISE(ABORT, 'audit_log append-only'); END;
CREATE TRIGGER audit_log_no_delete BEFORE DELETE ON audit_log
BEGIN SELECT RAISE(ABORT, 'audit_log append-only'); END;

-- Pengaturan non-rahasia (mis. masa simpan, bahasa). API key tetap di env/keychain.
CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL CHECK (json_valid(value))
);

-- Antrian job lokal (pengganti pg-boss).
CREATE TABLE jobs (
  id           TEXT PRIMARY KEY,
  queue        TEXT NOT NULL,
  payload      TEXT NOT NULL CHECK (json_valid(payload)),
  status       TEXT NOT NULL CHECK (status IN ('queued','active','completed','failed','dead')),
  attempts     INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL,
  run_after    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  locked_until TEXT,
  last_error   TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX jobs_pick_idx ON jobs (queue, status, run_after);
