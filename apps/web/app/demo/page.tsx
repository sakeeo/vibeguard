import { Report } from "../../components/Report";
import { demoReport } from "../../lib/demo";

export const dynamic = "force-dynamic";

export default async function Demo() {
  const result = await demoReport();
  if (!result) return <p>Laporan contoh butuh folder <code>corpus/</code> dari repositori.</p>;
  return <Report result={result} base="/demo" demo />;
}
