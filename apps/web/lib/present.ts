import type { Finding, ScanResult } from "@vibeguard/core";

/** Teks tampilan bersama (UI & ekspor). Bahasa default: id (NFR-15). */
export const GRADE_TEXT: Record<string, string> = {
  A: "Aman untuk pemeriksaan dasar",
  B: "Cukup aman, ada perbaikan kecil",
  C: "Ada celah serius, perbaiki sebelum promosi",
  D: "Ada celah kritis, data pengguna berisiko",
  E: "Sangat berisiko, perbaiki segera",
  F: "Sangat berisiko, perbaiki segera",
};
export const DISCLAIMER = "Skor ini mencakup pemeriksaan otomatis mode pasif, bukan jaminan keamanan penuh.";
export const SEVERITY_LABEL: Record<Finding["severity"], string> = { critical: "Kritis", high: "Tinggi", medium: "Sedang", low: "Rendah", info: "Info" };
export const SEVERITY_ICON: Record<Finding["severity"], string> = { critical: "✕", high: "!", medium: "!", low: "i", info: "i" };
export const STATUS_LABEL: Record<string, string> = {
  queued: "Menunggu",
  running: "Sedang memindai",
  completed: "Selesai",
  partial: "Selesai sebagian",
  failed: "Gagal",
  open: "Terbuka",
  fixed: "Sudah beres",
  not_an_issue: "Bukan masalah",
  accepted_risk: "Risiko diterima",
};
export const ERROR_TEXT: Record<string, string> = {
  target_rejected: "Alamat ini mengarah ke jaringan internal/terlarang, jadi tidak dipindai (perlindungan SSRF).",
  browser_missing: "Chromium untuk scan URL belum terpasang. Jalankan sekali di terminal: npx @muhammadlim/vibeguard install-browser, lalu pindai ulang.",
  scan_failed: "Situs tidak bisa dijangkau setelah beberapa percobaan. Periksa URL dan koneksi, lalu coba lagi.",
  unsupported_target: "Jenis target ini belum didukung di dashboard.",
  supabase_connection: "Tidak bisa terhubung ke database (kredensial ditolak atau server tidak terjangkau). Periksa connection string di Pengaturan.",
  integration_revoked: "Integrasi Supabase sudah dicabut. Tambahkan lagi di Pengaturan untuk memindai.",
};

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

export function locationText(f: Finding): string {
  return f.location.file ?? f.location.dbObject ?? f.location.component ?? f.location.url ?? "-";
}

const SEV_COLOR: Record<Finding["severity"], [string, string]> = {
  critical: ["#c50000", "#ffe5e5"],
  high: ["#ab570a", "#ffefcf"],
  medium: ["#7a5c00", "#fff6d6"],
  low: ["#0761d1", "#d3e5ff"],
  info: ["#4d4d4d", "#f2f2f2"],
};

/** Laporan HTML mandiri (tanpa skrip & tanpa sumber luar). Semua teks dari target di-escape. */
export function renderReportHtml(r: ScanResult, opts: { generatedAt?: string } = {}): string {
  const e = escapeHtml;
  const grade = r.score?.grade ?? "-";
  const rows = r.findings
    .map((f) => {
      const [fg, bg] = SEV_COLOR[f.severity];
      const fixes = [
        f.remediation.aiPrompt ? `<h4>Prompt untuk builder AI</h4><pre>${e(f.remediation.aiPrompt)}</pre>` : "",
        f.remediation.sql ? `<h4>SQL</h4><pre>${e(f.remediation.sql)}</pre>` : "",
        f.remediation.code ? `<h4>Kode</h4><pre>${e(f.remediation.code)}</pre>` : "",
      ].join("");
      return `<section class="f"><p><span class="b" style="color:${fg};background:${bg}">${SEVERITY_ICON[f.severity]} ${SEVERITY_LABEL[f.severity]}</span> <strong>${e(f.title)}</strong></p>
<p class="m">${e(f.ruleId)} · ${e(f.owasp.join(", "))} · ${e(f.cwe.join(", "))} · ${e(STATUS_LABEL[f.status ?? "open"] ?? "")}</p>
<p class="m">Lokasi: <code>${e(locationText(f))}</code>${f.evidence ? ` · Bukti: <code>${e(f.evidence)}</code>` : ""}</p>
<p>${e(f.remediation.summary)}</p>${fixes}</section>`;
    })
    .join("\n");
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Laporan VibeGuard — ${e(r.target.value)}</title>
<style>body{font:15px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;color:#4d4d4d;max-width:880px;margin:40px auto;padding:0 20px}h1,h2,strong{color:#171717}
.g{display:flex;gap:20px;align-items:center;border:1px solid #ebebeb;border-radius:12px;padding:20px}.gl{font-size:48px;font-weight:600;color:#171717;width:72px;height:72px;display:grid;place-items:center;border-radius:12px;background:#f2f2f2}
.f{border-top:1px solid #ebebeb;padding:14px 0}.b{border-radius:100px;padding:2px 10px;font-size:13px;font-weight:600}.m{font-size:13px;color:#6b6b6b}
pre{background:#f2f2f2;padding:12px;border-radius:8px;white-space:pre-wrap;font-size:13px}code{font-size:13px}</style></head>
<body><p class="m">Laporan VibeGuard · ${e(r.id)} · ${e(opts.generatedAt ?? r.completedAt ?? "")}</p>
<h1>${e(r.target.value)}</h1>
<div class="g"><div class="gl" aria-label="Nilai ${e(grade)}">${e(grade)}</div><div><strong>${e(GRADE_TEXT[grade] ?? "Belum dinilai")}</strong><br>
Kritis ${r.counts.critical} · Tinggi ${r.counts.high} · Sedang ${r.counts.medium} · Rendah ${r.counts.low}${r.status === "partial" ? " · <strong>Penilaian belum lengkap (parsial)</strong>" : ""}<br><span class="m">${DISCLAIMER}</span></div></div>
<h2>Temuan (${r.findings.length})</h2>
${rows || "<p>Tidak ada temuan.</p>"}
</body></html>`;
}
