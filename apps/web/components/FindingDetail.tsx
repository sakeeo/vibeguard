import type { Finding } from "@vibeguard/core";
import type { Explanation } from "@vibeguard/worker";
import Link from "next/link";
import { locationText, STATUS_LABEL } from "../lib/present";
import { CopyBlock } from "./CopyBlock";
import { SeverityBadge } from "./SeverityBadge";

export function FindingDetail({ f, explanation, back, children }: { f: Finding; explanation: Explanation; back: string; children?: React.ReactNode }) {
  return (
    <div className="narrow">
      <p><Link href={back}>← Kembali ke laporan</Link></p>
      <SeverityBadge severity={f.severity} />
      <h1 style={{ marginTop: 12 }}>{f.title}</h1>
      <p className="meta mono">{f.ruleId} · {f.owasp.join(", ")} · {f.cwe.join(", ")} · {STATUS_LABEL[f.status ?? "open"]}{f.confidence === "tentative" ? " · dugaan" : ""}</p>

      <h2>Apa masalahnya</h2>
      <p>{explanation.lay}</p>
      <p className="muted">Penjelasan: {explanation.generatedBy === "llm" ? "AI (dari data aturan tersamar)" : "template bawaan"}</p>
      <div className="card">
        <div className="meta">Lokasi</div>
        <div className="mono" style={{ wordBreak: "break-all" }}>{locationText(f)}</div>
        {f.evidence && (<><div className="meta" style={{ marginTop: 8 }}>Bukti (tersamar)</div><div className="mono">{f.evidence}</div></>)}
        {f.vuln?.ids?.length ? (<><div className="meta" style={{ marginTop: 8 }}>ID celah</div><div className="mono">{f.vuln.ids.join(", ")}</div></>) : null}
      </div>

      <h2>Cara memperbaiki</h2>
      <p>{f.remediation.summary}</p>
      {f.remediation.aiPrompt && <CopyBlock label="Prompt untuk builder AI" text={f.remediation.aiPrompt} />}
      {f.remediation.sql && <CopyBlock label="SQL" text={f.remediation.sql} />}
      {f.remediation.code && <CopyBlock label="Kode" text={f.remediation.code} />}
      {children}
    </div>
  );
}
