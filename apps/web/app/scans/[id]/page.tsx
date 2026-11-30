import { getScanResult } from "@vibeguard/worker";
import { notFound } from "next/navigation";
import { Report } from "../../../components/Report";
import { ScanForm } from "../../../components/ScanForm";
import { ScanProgress } from "../../../components/ScanProgress";
import { getContext } from "../../../lib/context";
import { ERROR_TEXT } from "../../../lib/present";

export const dynamic = "force-dynamic";

export default async function ScanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = getContext();
  const row = db.prepare("select status, error_code, target_value from scans where id = ?").get(id) as { status: string; error_code: string | null; target_value: string } | undefined;
  if (!row) notFound();
  if (row.status === "queued" || row.status === "running") return <ScanProgress id={id} target={row.target_value} />;
  if (row.status === "failed") {
    return (
      <div className="narrow">
        <h1>Scan gagal</h1>
        <p className="mono">{row.target_value}</p>
        <p className="warn">{ERROR_TEXT[row.error_code ?? ""] ?? "Terjadi galat saat memindai."}</p>
        <div className="card" style={{ marginTop: 16 }}><ScanForm initialUrl={row.target_value} compact /></div>
      </div>
    );
  }
  const result = getScanResult(db, id);
  return (
    <>
      <Report result={result} base={`/scans/${id}`} />
      <h2>Pindai ulang setelah memperbaiki</h2>
      <div className="card narrow"><ScanForm initialUrl={result.target.value} compact /></div>
    </>
  );
}
