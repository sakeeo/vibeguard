import { templateExplanation } from "@vibeguard/worker";
import { notFound } from "next/navigation";
import { FindingDetail } from "../../../../components/FindingDetail";
import { demoReport } from "../../../../lib/demo";

export const dynamic = "force-dynamic";

export default async function DemoFinding({ params }: { params: Promise<{ fid: string }> }) {
  const { fid } = await params;
  const f = (await demoReport())?.findings.find((x) => x.id === fid);
  if (!f) notFound();
  return (
    <>
      <span className="ribbon">Contoh</span>
      <FindingDetail f={f} explanation={templateExplanation(f)} back="/demo" />
    </>
  );
}
