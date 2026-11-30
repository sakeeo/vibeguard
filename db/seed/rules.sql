-- Seed katalog aturan dari docs/RULE_CATALOG.md §1 (versi aturan 1.0).
-- Dibuat ulang bila katalog berubah. 'variable' = keparahan ditentukan per temuan (FR-05 / modifier).
INSERT INTO rules (id, version, severity, owasp, cwe) VALUES
  ('VG-SUPA-001', '1.0', 'critical', '{A01:2025}', '{CWE-284}'),  -- Tabel terbaca anonim (RLS mati/grant terbuka)
  ('VG-SUPA-002', '1.0', 'high', '{A01:2025}', '{CWE-284}'),  -- RLS tidak aktif di tabel skema terekspos
  ('VG-SUPA-003', '1.0', 'high', '{A01:2025}', '{CWE-284,CWE-639}'),  -- Policy terlalu longgar (using (true))
  ('VG-SUPA-004', '1.0', 'medium', '{A01:2025}', '{CWE-732}'),  -- Grant anon/authenticated berlebih
  ('VG-SUPA-005', '1.0', 'critical', '{A01:2025,A04:2025}', '{CWE-798}'),  -- service_role key di kode klien
  ('VG-SUPA-006', '1.0', 'medium', '{A01:2025}', '{CWE-284}'),  -- Storage bucket publik berisi objek
  ('VG-FB-001', '1.0', 'critical', '{A01:2025}', '{CWE-284}'),  -- Firestore/RTDB terbaca anonim
  ('VG-FB-002', '1.0', 'high', '{A01:2025}', '{CWE-284}'),  -- Firebase Storage terbuka
  ('VG-SEC-001', '1.0', 'variable', '{A04:2025,A02:2025}', '{CWE-798}'),  -- Secret di bundle frontend
  ('VG-SEC-002', '1.0', 'high', '{A04:2025,A02:2025}', '{CWE-798}'),  -- Secret di repo
  ('VG-SEC-003', '1.0', 'critical', '{A02:2025}', '{CWE-538}'),  -- File .env / .git terbit di web
  ('VG-HDR-001', '1.0', 'low', '{A02:2025}', '{CWE-693}'),  -- Header keamanan hilang
  ('VG-HDR-002', '1.0', 'high', '{A02:2025}', '{CWE-942}'),  -- CORS * dengan kredensial / origin dipantulkan
  ('VG-HDR-003', '1.0', 'medium', '{A02:2025}', '{CWE-540}'),  -- Source map produksi terbit
  ('VG-HDR-004', '1.0', 'medium', '{A02:2025}', '{CWE-614,CWE-1004}'),  -- Cookie sesi tanpa Secure/HttpOnly
  ('VG-DEP-001', '1.0', 'variable', '{A03:2025}', '{}'),  -- Library JS bercelah di frontend
  ('VG-DEP-002', '1.0', 'variable', '{A03:2025}', '{}'),  -- Dependensi bercelah di lockfile
  ('VG-PAY-001', '1.0', 'critical', '{A08:2025}', '{CWE-345}'),  -- Webhook DOKU/Midtrans/Xendit tanpa validasi tanda tangan
  ('VG-PAY-002', '1.0', 'critical', '{A08:2025,A06:2025}', '{CWE-602}'),  -- Status pembayaran dipercaya dari klien
  ('VG-AI-001', '1.0', 'high', '{LLM10:2025}', '{CWE-770}'),  -- Endpoint AI tanpa batas request
  ('VG-AI-002', '1.0', 'critical', '{LLM02:2025,A04:2025}', '{CWE-798}'),  -- Key penyedia AI di frontend
  ('VG-AI-003', '1.0', 'medium', '{LLM07:2025}', '{CWE-200}'),  -- System prompt terekspos di bundle
  ('VG-ERR-001', '1.0', 'medium', '{A10:2025}', '{CWE-209}')  -- Stack trace di respons error
ON CONFLICT (id) DO UPDATE SET version = EXCLUDED.version, severity = EXCLUDED.severity, owasp = EXCLUDED.owasp, cwe = EXCLUDED.cwe;
