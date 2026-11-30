"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function ScanForm({ initialUrl = "", compact = false }: { initialUrl?: string; compact?: boolean }) {
  const router = useRouter();
  const [url, setUrl] = useState(initialUrl);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/scans", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, consent }) });
    const data = (await res.json().catch(() => ({}))) as { id?: string; detail?: string; title?: string };
    setBusy(false);
    if (res.ok && data.id) router.push(`/scans/${data.id}`);
    else setError(data.detail ?? data.title ?? "Gagal memulai scan.");
  }

  return (
    <form onSubmit={submit} aria-describedby="scan-hint">
      {!compact && (
        <div className="tabs" role="tablist" aria-label="Jenis target">
          <button type="button" role="tab" aria-selected="true" className="tab">URL publik</button>
          <button type="button" role="tab" aria-selected="false" className="tab" disabled title="Tersedia lewat CLI (Fase 6)">Folder lokal · segera</button>
        </div>
      )}
      <div className="row">
        <label htmlFor="url" className="sr-only">URL aplikasi</label>
        <input id="url" type="url" required placeholder="https://app-kamu.vercel.app" value={url} onChange={(e) => setUrl(e.target.value)} autoComplete="url" />
        <button type="submit" className="btn btn-primary" disabled={!consent || busy || !url}>{busy ? "Memulai…" : compact ? "Pindai ulang" : "Pindai"}</button>
      </div>
      <label className="check">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>Saya pemilik aplikasi ini atau punya izin memindainya</span>
      </label>
      <p id="scan-hint" className="muted">Mode pasif · maks 1 request/detik · alamat internal diblokir · isi data tidak disimpan</p>
      <p className="error" role="alert" aria-live="assertive">{error}</p>
    </form>
  );
}
