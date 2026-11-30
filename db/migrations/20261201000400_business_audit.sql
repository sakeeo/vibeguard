-- migrate:up
CREATE TABLE subscriptions (
  id                 text PRIMARY KEY,
  user_id            text UNIQUE NOT NULL REFERENCES users(id),
  plan               text NOT NULL,
  status             text NOT NULL CHECK (status IN ('active','past_due','canceled')),
  current_period_end timestamptz NOT NULL
);

CREATE TABLE payments (                                     -- ADR-0010
  id              text PRIMARY KEY,
  subscription_id text REFERENCES subscriptions(id),
  doku_invoice    text UNIQUE NOT NULL,                     -- kunci idempotensi
  amount_idr      bigint NOT NULL CHECK (amount_idr >= 0),
  status          text NOT NULL,
  raw_event_hash  bytea NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (                                    -- NFR-06, append-only
  id            bigserial PRIMARY KEY,
  at            timestamptz NOT NULL DEFAULT now(),
  actor_user_id text,
  actor_type    text NOT NULL CHECK (actor_type IN ('user','system','worker')),
  action        text NOT NULL,                              -- scan.create, integration.token_used, …
  target        text,
  scope         jsonb,
  ip_hash       bytea
);
-- Append-only: app_role hanya boleh menambah dan membaca.
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM app_role;

-- migrate:down
DROP TABLE audit_log;
DROP TABLE payments;
DROP TABLE subscriptions;
