import { addIntegration } from "@vibeguard/supabase";
import { NextResponse } from "next/server";
import { problem } from "../../../lib/api";
import { getContext } from "../../../lib/context";

export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { connectionString?: unknown } | null;
  if (typeof b?.connectionString !== "string" || b.connectionString.length > 1000) return problem(400, "Connection string wajib diisi");
  const ctx = getContext();
  try {
    const r = await addIntegration(ctx.db, ctx.secretKey, b.connectionString.trim());
    return NextResponse.json({ id: r.id, ref: r.ref, warning: r.warning ?? null }, { status: 201 });
  } catch (err) {
    // Pesan sudah disaring (tanpa password) oleh paket supabase.
    return problem(400, "Gagal menambah koneksi", (err as Error).message);
  }
}
