"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function MarkForm({ scanId, fingerprint, current }: { scanId: string; fingerprint: string; current: string }) {
  const router = useRouter();
  const [status, setStatus] = useState(current === "open" ? "not_an_issue" : "open");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/findings/mark", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ scanId, fingerprint, status, reason }) });
    const data = (await res.json().catch(() => ({}))) as { detail?: string };
    if (res.ok) {
      setMsg("Tersimpan. Tanda ini berlaku juga untuk scan berikutnya.");
      router.refresh();
    } else setMsg(data.detail ?? "Gagal menyimpan.");
  }
  return (
    <form onSubmit={submit} className="card" style={{ marginTop: 24 }}>
      <h3 style={{ marginTop: 0 }}>Tandai temuan</h3>
      <label htmlFor="mark-status" className="meta">Status</label>
      <div><select id="mark-status" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="not_an_issue">Bukan masalah</option>
        <option value="accepted_risk">Risiko diterima</option>
        <option value="open">Buka kembali</option>
      </select></div>
      <label htmlFor="mark-reason" className="meta">Alasan (wajib)</label>
      <textarea id="mark-reason" required maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="mis. key uji, bukan produksi" />
      <div className="row" style={{ marginTop: 8 }}><button className="btn" type="submit" disabled={!reason.trim()}>Simpan tanda</button></div>
      <p className="muted" aria-live="polite">{msg}</p>
    </form>
  );
}
