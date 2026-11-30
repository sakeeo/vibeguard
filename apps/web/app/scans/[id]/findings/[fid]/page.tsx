import { explainFinding, getScanResult, llmConfigFromEnv } from "@vibeguard/worker";
import { notFound } from "next/navigation";
import { FindingDetail } from "../../../../../components/FindingDetail";
import { MarkForm } from "../../../../../components/MarkForm";
import { getContext } from "../../../../../lib/context";

export const dynamic = "force-dynamic";

export default async function FindingPage({ params }: { params: Promise<{ id: string; fid: string }> }) {
  const { id, fid } = await params;
  const { db } = getContext();
  const exists = db.prepare("select 1 from scans where id = ?").get(id);
  if (!exists) notFound();
  const f = getScanResult(db, id).findings.find((x) => x.id === fid);
  if (!f) notFound();
  const explanation = await explainFinding(f, { db, llm: llmConfigFromEnv() });
  return (
    <FindingDetail f={f} explanation={explanation} back={`/scans/${id}`}>
      <MarkForm scanId={id} fingerprint={f.fingerprint} current={f.status ?? "open"} />
    </FindingDetail>
  );
}
