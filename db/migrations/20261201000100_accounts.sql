-- migrate:up
CREATE TABLE users (
  id                text PRIMARY KEY,                       -- usr_…
  email             citext UNIQUE NOT NULL,
  email_verified_at timestamptz,
  locale            text NOT NULL DEFAULT 'id',
  plan              text NOT NULL DEFAULT 'free' CHECK (plan IN ('free','builder','pro','agency')),
  created_at        timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz                             -- soft delete, dibersihkan 30 hari
);

CREATE TABLE auth_identities (                              -- ADR-0009
  id           text PRIMARY KEY,
  user_id      text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider     text NOT NULL CHECK (provider IN ('email','google','github')),
  provider_uid text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_uid)
);

CREATE TABLE magic_link_tokens (
  token_hash bytea PRIMARY KEY,                             -- sha256; token mentah tidak disimpan
  email      citext NOT NULL,
  expires_at timestamptz NOT NULL,                          -- +15 menit
  used_at    timestamptz
);

CREATE TABLE sessions (
  id_hash    bytea PRIMARY KEY,
  user_id    text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  ip         inet,
  user_agent text
);

CREATE TABLE api_tokens (                                   -- CLI & MCP
  id           text PRIMARY KEY,
  user_id      text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash   bytea UNIQUE NOT NULL,
  audience     text NOT NULL CHECK (audience IN ('cli','mcp')),
  last_used_at timestamptz,
  expires_at   timestamptz,
  revoked_at   timestamptz
);

-- migrate:down
DROP TABLE api_tokens;
DROP TABLE sessions;
DROP TABLE magic_link_tokens;
DROP TABLE auth_identities;
DROP TABLE users;
