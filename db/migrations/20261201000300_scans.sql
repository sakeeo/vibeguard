-- migrate:up
CREATE TABLE scans (
  id                text PRIMARY KEY,
  project_id        text REFERENCES projects(id) ON DELETE CASCADE,
  user_id           text REFERENCES users(id) ON DELETE SET NULL,   -- null = anonim
  target_type       text NOT NULL CHECK (target_type IN ('url','repo','supabase')),
  target_value      text NOT NULL,                                   -- tanpa query string
  source            text NOT NULL CHECK (source IN ('web','cli_upload','mcp','api')),
  status            text NOT NULL CHECK (status IN ('queued','running','completed','partial','failed')),
  grade             char(1) CHECK (grade IN ('A','B','C','D','E','F')),
  points            smallint CHECK (points BETWEEN 0 AND 100),
  formula_version   text,
  rules_version     text NOT NULL,
  requester_ip_hash bytea,                                           -- bukan IP mentah
  created_at        timestamptz NOT NULL DEFAULT now(),
  started_at        timestamptz,
  completed_at      timestamptz,
  expires_at        timestamptz NOT NULL DEFAULT now() + interval '90 days'
);
CREATE INDEX scans_expires_idx ON scans (expires_at);
CREATE INDEX scans_project_created_idx ON scans (project_id, created_at DESC);

CREATE TABLE guest_scans (                                  -- FR-21
  scan_id          text PRIMARY KEY REFERENCES scans(id) ON DELETE CASCADE,
  guest_token_hash bytea NOT NULL,
  unlocked_email   citext
);

CREATE TABLE scan_tool_runs (                               -- NFR-14
  scan_id     text REFERENCES scans(id) ON DELETE CASCADE,
  tool        text NOT NULL,
  version     text NOT NULL,
  status      text NOT NULL CHECK (status IN ('ok','failed','timeout','skipped')),
  duration_ms integer,
  error_code  text,                                         -- tanpa pesan mentah dari target
  PRIMARY KEY (scan_id, tool)
);

CREATE TABLE rules (
  id       text PRIMARY KEY,                                -- VG-SUPA-001
  version  text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('critical','high','medium','low','info','variable')),
  owasp    text[] NOT NULL,
  cwe      text[] NOT NULL,
  enabled  boolean NOT NULL DEFAULT true
);

CREATE TABLE findings (
  id              text PRIMARY KEY,
  scan_id         text NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
  rule_id         text NOT NULL REFERENCES rules(id),
  fingerprint     char(64) NOT NULL,
  severity        text NOT NULL CHECK (severity IN ('critical','high','medium','low','info')),
  -- CHECK status/confidence mengikuti INTERFACE_CONTRACT §1.1 (belum tertulis di DATA_MODEL).
  confidence      text NOT NULL CHECK (confidence IN ('confirmed','firm','tentative')),
  location        jsonb NOT NULL,
  evidence_masked text,                                     -- FR-11
  vuln            jsonb,                                    -- cvss4, epss, kev
  explanation     jsonb,
  status          text NOT NULL DEFAULT 'open' CHECK (status IN ('open','fixed','not_an_issue','accepted_risk')),
  UNIQUE (scan_id, fingerprint)
);
CREATE INDEX findings_fingerprint_idx ON findings (fingerprint);

CREATE TABLE finding_status_events (                        -- FR-08; per proyek + fingerprint
  id          bigserial PRIMARY KEY,
  project_id  text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  fingerprint char(64) NOT NULL,
  rule_id     text NOT NULL,
  status      text NOT NULL CHECK (status IN ('open','not_an_issue','accepted_risk')),
  reason      text NOT NULL,
  user_id     text REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX finding_status_events_lookup_idx ON finding_status_events (project_id, fingerprint, created_at DESC);

-- migrate:down
DROP TABLE finding_status_events;
DROP TABLE findings;
DROP TABLE rules;
DROP TABLE scan_tool_runs;
DROP TABLE guest_scans;
DROP TABLE scans;
