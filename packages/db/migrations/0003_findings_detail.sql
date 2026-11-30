-- Detail temuan yang dibutuhkan untuk menyusun ulang Finding (INTERFACE_CONTRACT §1.1):
-- judul, sumber, OWASP/CWE per temuan, dan saran perbaikan. Tidak berisi data target.
ALTER TABLE findings ADD COLUMN detail TEXT CHECK (detail IS NULL OR json_valid(detail));
