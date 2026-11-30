import Link from "next/link";
import { ScanForm } from "../components/ScanForm";
import { getContext } from "../lib/context";
import { listScans, previousGrade } from "../lib/data";
import { STATUS_LABEL } from "../lib/present";

export const dynamic = "force-dynamic";

const ORDER = ["A", "B", "C", "D", "E", "F"];
function trend(now: string | null, before: string | null) {
  if (!now || !before || now === before) return "";
  return ORDER.indexOf(now) < ORDER.indexOf(before) ? " ↑" : " ↓";
}

export default function Home() {
  const ctx = getContext();
  const scans = listScans(ctx.db);
  return (
    <div className="narrow">
      <h1>Pindai aplikasimu</h1>
      <div className="card">
        <ScanForm />
      </div>

      <h2>Riwayat</h2>
      {scans.length === 0 ? (
        <p>
          Belum ada scan. <Link href="/demo">Lihat laporan contoh</Link>
        </p>
      ) : (
        <div className="table-wrap"><table>
          <thead>
            <tr><th scope="col">Target</th><th scope="col">Nilai</th><th scope="col">Status</th><th scope="col">Waktu</th></tr>
          </thead>
          <tbody>
            {scans.map((s) => (
              <tr key={s.id}>
                <td className="mono"><Link href={`/scans/${s.id}`}>{new URL(s.target_value).host}{new URL(s.target_value).pathname === "/" ? "" : new URL(s.target_value).pathname}</Link></td>
                <td><strong>{s.grade ?? "—"}</strong>{trend(s.grade, previousGrade(ctx.db, s))}</td>
                <td>{STATUS_LABEL[s.status] ?? s.status}</td>
                <td><time dateTime={s.created_at}>{new Date(s.created_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}</time></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      <p className="muted">Disimpan di <span className="mono path">{ctx.dbFile}</span> · dihapus otomatis setelah 90 hari</p>
    </div>
  );
}
