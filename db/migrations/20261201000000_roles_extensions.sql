-- migrate:up
-- Role aplikasi (NOLOGIN). User login dibuat terpisah: db/dev-roles.sql (dev) / secret manager (prod).
-- Role berlaku per cluster, jadi dibuat idempoten.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_role') THEN
    CREATE ROLE app_role NOLOGIN;
  END IF;
END $$;

CREATE EXTENSION IF NOT EXISTS citext;

GRANT USAGE ON SCHEMA public TO app_role;
-- Tabel baru otomatis bisa dipakai app_role (DML saja, tanpa TRUNCATE/DDL).
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_role;

-- migrate:down
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE USAGE, SELECT ON SEQUENCES FROM app_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLES FROM app_role;
REVOKE USAGE ON SCHEMA public FROM app_role;
DROP EXTENSION IF EXISTS citext;
-- app_role tidak di-drop: role berlaku untuk seluruh cluster dan bisa dipakai database lain.
