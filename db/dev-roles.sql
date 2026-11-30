-- Role LOGIN untuk dev lokal & tes. JANGAN dipakai di produksi:
-- di produksi user login aplikasi dibuat lewat secret manager, bukan file ini.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vibeguard_app') THEN
    CREATE ROLE vibeguard_app LOGIN PASSWORD 'vibeguard_app' IN ROLE app_role;
  END IF;
END $$;
