"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CopyBlock } from "./CopyBlock";

export interface IntegrationView {
  id: string;
  ref: string;
  createdAt: string;
  revoked: boolean;
}

const READER_SQL = `-- Jalankan di SQL Editor Supabase. Role ini TIDAK punya hak ke tabel mana pun;
-- VibeGuard hanya membaca katalog (RLS, policy, grant).
create role vibeguard_reader login password '<ganti-password-kuat>';
grant usage on schema storage to vibeguard_reader;
grant select on storage.buckets to vibeguard_reader;  -- opsional: cek bucket publik`;

export function SupabaseIntegrations({ items }: { items: IntegrationView[] }) {
  const router = useRouter();
  const [conn, setConn] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function call(url: string, body?: object) {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
    return { res, data: (await res.json().catch(() => ({}))) as { id?: string; warning?: string | null; detail?: string; title?: string } };
  }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { res, data } = await call("/api/integrations", { connectionString: conn });
    setBusy(false);
    setConn("");
    setMsg(res.ok ? `Tersimpan terenkripsi.${data.warning ? ` ⚠ ${data.warning}` : ""}` : (data.detail ?? data.title ?? "Gagal."));
    router.refresh();
  }
  async function scan(id: string) {
    const { res, data } = await call(`/api/integrations/${id}/scan`);
    if (res.ok && data.id) router.push(`/scans/${data.id}`);
    else setMsg(data.detail ?? "Gagal memulai scan.");
  }
  async function revoke(id: string) {
    const { res, data } = await call(`/api/integrations/${id}/revoke`);
    setMsg(res.ok ? "Dicabut. Kredensial terenkripsi sudah dihapus." : (data.detail ?? "Gagal."));
    router.refresh();
  }

  return (
    <div>
      <p>Hubungkan database Supabase <strong>milik Anda sendiri</strong> untuk memeriksa RLS, policy, grant, dan bucket. Koneksi read-only; isi tabel tidak pernah dibaca.</p>
      {items.length > 0 && (
        <div className="table-wrap"><table>
          <thead><tr><th scope="col">Koneksi</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Aksi</span></th></tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td className="mono path">{i.ref}</td>
                <td>{i.revoked ? "Dicabut" : "Aktif"}</td>
                <td>{!i.revoked && (<div className="row"><button className="btn" type="button" onClick={() => scan(i.id)}>Pindai</button><button className="btn btn-danger" type="button" onClick={() => revoke(i.id)}>Cabut</button></div>)}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      <form onSubmit={add} style={{ marginTop: 12 }}>
        <label htmlFor="conn" className="meta">Connection string (postgresql://user:password@host:5432/postgres)</label>
        <div className="row">
          <input id="conn" type="password" autoComplete="off" spellCheck={false} value={conn} onChange={(e) => setConn(e.target.value)} style={{ flex: 1, minWidth: 240 }} />
          <button className="btn btn-primary" type="submit" disabled={!conn || busy}>{busy ? "Menguji koneksi…" : "Tambah"}</button>
        </div>
        <p className="muted">Disimpan terenkripsi (AES-256-GCM) di folder data lokal. Tidak pernah ditampilkan lagi.</p>
      </form>
      <p className="muted" aria-live="polite">{msg}</p>
      <details><summary className="muted">Cara membuat role pembaca yang aman</summary><CopyBlock label="SQL role pembaca" text={READER_SQL} /></details>
    </div>
  );
}
