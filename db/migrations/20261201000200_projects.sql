-- migrate:up
CREATE TABLE projects (
  id         text PRIMARY KEY,
  owner_id   text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       text NOT NULL,
  url        text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX projects_owner_idx ON projects (owner_id);

CREATE TABLE verifications (                                -- FR-20
  id          text PRIMARY KEY,
  project_id  text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  method      text NOT NULL CHECK (method IN ('well_known','supabase_oauth')),
  token_hash  bytea NOT NULL,
  status      text NOT NULL CHECK (status IN ('pending','verified','expired','failed')),
  verified_at timestamptz,
  expires_at  timestamptz NOT NULL
);

CREATE TABLE integrations (                                 -- ADR-0005, ADR-0011
  id               text PRIMARY KEY,
  project_id       text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  provider         text NOT NULL CHECK (provider IN ('supabase')),
  external_ref     text NOT NULL,                           -- supabase project ref
  scopes           text[] NOT NULL,
  access_ct        bytea NOT NULL,
  refresh_ct       bytea,
  iv               bytea NOT NULL,
  wrapped_dek      bytea NOT NULL,
  kek_id           text NOT NULL,
  token_expires_at timestamptz,
  status           text NOT NULL CHECK (status IN ('active','revoked','error')),
  created_at       timestamptz NOT NULL DEFAULT now(),
  revoked_at       timestamptz
);

-- migrate:down
DROP TABLE integrations;
DROP TABLE verifications;
DROP TABLE projects;
