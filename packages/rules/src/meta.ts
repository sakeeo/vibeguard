import type { RawFinding } from "@vibeguard/scanner";

type Meta = Pick<RawFinding, "title" | "owasp" | "cwe" | "remediation">;

/** Metadata aturan web dari docs/RULE_CATALOG.md (teks awam berbahasa Indonesia). */
export const RULE_META: Record<string, Meta> = {
  "VG-SUPA-001": {
    title: "Siapa pun bisa membaca tabel Supabase tanpa login",
    owasp: ["A01:2025"],
    cwe: ["CWE-284"],
    remediation: {
      summary: "Aktifkan RLS (aturan akses per baris) dan buat policy berbasis auth.uid(), atau cabut akses anon.",
      sql: "alter table public.<tabel> enable row level security;\ncreate policy \"pemilik saja\" on public.<tabel> for select using (auth.uid() = user_id);\nrevoke select on public.<tabel> from anon;",
      aiPrompt: "Aktifkan Row Level Security di tabel Supabase <tabel>, buat policy select/insert/update/delete yang hanya mengizinkan pemilik baris (auth.uid() = user_id), dan cabut grant untuk role anon.",
    },
  },
  "VG-SUPA-005": {
    title: "Kunci service_role Supabase ada di kode browser",
    owasp: ["A01:2025", "A04:2025"],
    cwe: ["CWE-798"],
    remediation: {
      summary: "Rotasi kunci service_role sekarang juga, lalu pakai hanya di server. Di browser pakai anon/publishable key.",
      aiPrompt: "Hapus SUPABASE_SERVICE_ROLE_KEY dari semua kode klien dan variabel NEXT_PUBLIC_/VITE_. Pindahkan operasi yang butuh service_role ke route server atau Edge Function.",
    },
  },
  "VG-FB-001": {
    title: "Database Firebase bisa dibaca tanpa login",
    owasp: ["A01:2025"],
    cwe: ["CWE-284"],
    remediation: {
      summary: "Ubah Security Rules agar membaca data butuh login dan kepemilikan.",
      code: "rules_version = '2';\nservice cloud.firestore {\n  match /databases/{db}/documents {\n    match /{col}/{doc} {\n      allow read, write: if request.auth != null && request.auth.uid == resource.data.ownerId;\n    }\n  }\n}",
      aiPrompt: "Perketat Firebase Security Rules: tolak akses tanpa login dan izinkan baca/tulis hanya untuk pemilik dokumen.",
    },
  },
  "VG-FB-002": {
    title: "Isi Firebase Storage bisa didaftar tanpa login",
    owasp: ["A01:2025"],
    cwe: ["CWE-284"],
    remediation: {
      summary: "Batasi Storage Rules: list/read hanya untuk pengguna yang berhak.",
      code: "service firebase.storage {\n  match /b/{bucket}/o {\n    match /users/{uid}/{all=**} {\n      allow read, write: if request.auth != null && request.auth.uid == uid;\n    }\n  }\n}",
    },
  },
  "VG-SEC-001": {
    title: "Secret ada di JavaScript yang dikirim ke browser",
    owasp: ["A04:2025", "A02:2025"],
    cwe: ["CWE-798"],
    remediation: {
      summary: "Anggap secret sudah bocor: rotasi di dashboard penyedia, lalu pindahkan pemakaiannya ke server.",
      aiPrompt: "Pindahkan semua pemanggilan API yang memakai secret key ke route server, baca key dari env server (tanpa awalan NEXT_PUBLIC_/VITE_), dan pastikan bundle frontend tidak memuat key tersebut.",
    },
  },
  "VG-SEC-003": {
    title: "File konfigurasi sensitif bisa diunduh publik",
    owasp: ["A02:2025"],
    cwe: ["CWE-538"],
    remediation: {
      summary: "Hapus file dari folder publik/hasil build, blokir di server, dan rotasi semua secret di dalamnya.",
    },
  },
  "VG-HDR-001": {
    title: "Header keamanan penting belum dipasang",
    owasp: ["A02:2025"],
    cwe: ["CWE-693"],
    remediation: {
      summary: "Tambahkan header keamanan di konfigurasi hosting atau middleware.",
      code: "// next.config.js\nheaders: async () => [{ source: '/(.*)', headers: [\n  { key: 'Content-Security-Policy', value: \"default-src 'self'\" },\n  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },\n  { key: 'X-Content-Type-Options', value: 'nosniff' },\n  { key: 'X-Frame-Options', value: 'DENY' },\n]}]",
    },
  },
  "VG-HDR-002": {
    title: "CORS mengizinkan situs mana pun memakai sesi pengguna",
    owasp: ["A02:2025"],
    cwe: ["CWE-942"],
    remediation: { summary: "Izinkan hanya origin tepercaya; jangan memantulkan header Origin bersama Allow-Credentials: true." },
  },
  "VG-HDR-003": {
    title: "Source map produksi bisa diunduh (kode sumber terbuka)",
    owasp: ["A02:2025"],
    cwe: ["CWE-540"],
    remediation: { summary: "Matikan source map publik di build produksi (mis. productionBrowserSourceMaps: false) atau unggah ke layanan error tracking saja." },
  },
  "VG-HDR-004": {
    title: "Cookie sesi tanpa flag Secure/HttpOnly",
    owasp: ["A02:2025"],
    cwe: ["CWE-614", "CWE-1004"],
    remediation: { summary: "Set cookie sesi dengan Secure, HttpOnly, dan SameSite=Lax/Strict." },
  },
  "VG-DEP-001": {
    title: "Library JavaScript di halaman punya celah keamanan yang diketahui",
    owasp: ["A03:2025"],
    cwe: ["CWE-1395"],
    remediation: { summary: "Perbarui library ke versi yang sudah diperbaiki." },
  },
  "VG-AI-002": {
    title: "Key penyedia AI ada di kode browser",
    owasp: ["LLM02:2025", "A04:2025"],
    cwe: ["CWE-798"],
    remediation: {
      summary: "Rotasi key AI dan panggil API AI hanya dari server, dengan batas request per pengguna.",
      aiPrompt: "Pindahkan pemanggilan API OpenAI/Anthropic/DeepSeek ke route server yang memeriksa login dan memakai rate limit; hapus key dari kode klien.",
    },
  },
  "VG-AI-003": {
    title: "System prompt AI terlihat di kode browser",
    owasp: ["LLM07:2025"],
    cwe: ["CWE-200"],
    remediation: { summary: "Simpan system prompt di server; jangan kirim instruksi rahasia ke browser." },
  },
  "VG-ERR-001": {
    title: "Pesan error membocorkan stack trace server",
    owasp: ["A10:2025"],
    cwe: ["CWE-209"],
    remediation: { summary: "Tampilkan pesan error generik di produksi; catat detail hanya di log server." },
  },
};

export function finding(ruleId: string, over: Omit<RawFinding, "ruleId" | "title" | "owasp" | "cwe" | "remediation" | "source"> & Partial<RawFinding>): RawFinding {
  const meta = RULE_META[ruleId];
  if (!meta) throw new Error(`metadata aturan ${ruleId} tidak ada`);
  return { ruleId, source: "rule-engine", ...meta, ...over };
}
