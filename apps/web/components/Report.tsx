import type { ScanResult } from "@vibeguard/core";
import Link from "next/link";
import { DISCLAIMER, GRADE_TEXT, locationText, STATUS_LABEL } from "../lib/present";
import { SeverityBadge } from "./SeverityBadge";

export function Report({ result, base, demo = false, targetLabel }: { result: ScanResult; base: string; demo?: boolean; targetLabel?: string }) {
  const grade = result.score?.grade;
  const c = result.counts;
  return (
    <div>
      {demo && <span className="ribbon">Contoh · data dari korpus aplikasi rentan buatan sendiri</span>}
      <p className="mono muted">{targetLabel ?? result.target.value}</p>
      <section className="card grade" aria-label={`Nilai ${grade ?? "belum ada"}`}>
        <div className={`grade-letter g-${grade ?? "none"}`} aria-hidden="true">{grade ?? "—"}</div>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, lineHeight: "32px" }}>{grade ? GRADE_TEXT[grade] : "Belum dinilai"}</h1>
          <p style={{ margin: "4px 0" }}>Kritis {c.critical} · Tinggi {c.high} · Sedang {c.medium} · Rendah {c.low}</p>
          <p className="muted" style={{ margin: 0 }}>{DISCLAIMER}</p>
        </div>
      </section>
      {result.status === "partial" && (
        <p className="warn">Penilaian belum lengkap: sebagian pemeriksaan gagal ({result.tools.filter((t) => t.status !== "ok").map((t) => t.name).join(", ")}). Nilai mungkin lebih buruk dari yang tampil.</p>
      )}
      {!demo && (
        <div className="row" style={{ marginTop: 16 }}>
          <a className="btn" href={`${base}/export/html`}>Unduh HTML</a>
          <a className="btn" href={`${base}/export/json`}>Ekspor JSON</a>
          <a className="btn" href={`${base}/export/sarif`}>Ekspor SARIF</a>
        </div>
      )}
      <h2>Temuan ({result.findings.length})</h2>
      {result.findings.length === 0 && <p>Tidak ada temuan pada pemeriksaan mode pasif.</p>}
      <div>
        {result.findings.map((f) => (
          <div className="finding" key={f.id}>
            <SeverityBadge severity={f.severity} />
            <div>
              <Link className="title" href={`${base}/findings/${f.id}`}>{f.title}</Link>
              <div className="meta mono">{f.ruleId} · {locationText(f)}</div>
            </div>
            <span className="muted">{(f.status ?? "open") !== "open" ? STATUS_LABEL[f.status ?? "open"] : ""}{f.confidence === "tentative" ? " dugaan" : ""}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
