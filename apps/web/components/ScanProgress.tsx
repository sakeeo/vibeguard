"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

const STEPS = ["Memvalidasi URL & memblokir alamat internal", "Membuka halaman di browser terisolasi", "Menjalankan aturan pemeriksaan", "Menghitung nilai A–F"];

export function ScanProgress({ id, target }: { id: string; target: string }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(async () => {
      const res = await fetch(`/api/scans/${id}`, { cache: "no-store" });
      const s = (await res.json().catch(() => ({}))) as { status?: string };
      if (s.status && !["queued", "running"].includes(s.status)) {
        clearInterval(t);
        router.refresh();
      }
    }, 1500);
    return () => clearInterval(t);
  }, [id, router]);
  return (
    <div className="narrow">
      <h1>Memindai…</h1>
      <p className="mono">{target}</p>
      <div className="card" aria-live="polite" aria-busy="true">
        <ul className="steps">{STEPS.map((s) => <li key={s}>◌ {s}</li>)}</ul>
        <p className="muted">Biasanya kurang dari 1 menit. Halaman ini akan diperbarui otomatis.</p>
      </div>
    </div>
  );
}
