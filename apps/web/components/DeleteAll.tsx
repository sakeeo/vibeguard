"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function DeleteAll() {
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState("");
  async function run(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/data/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm }) });
    const data = (await res.json().catch(() => ({}))) as { scans?: number; detail?: string };
    setMsg(res.ok ? `${data.scans ?? 0} scan dihapus.` : (data.detail ?? "Gagal menghapus."));
    setConfirm("");
    router.refresh();
  }
  return (
    <form onSubmit={run}>
      <label htmlFor="confirm" className="meta">Ketik HAPUS untuk menghapus semua riwayat scan dan tanda temuan</label>
      <div className="row"><input id="confirm" type="text" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
        <button className="btn btn-danger" type="submit" disabled={confirm !== "HAPUS"}>Hapus semua riwayat</button></div>
      <p className="muted" aria-live="polite">{msg}</p>
    </form>
  );
}
