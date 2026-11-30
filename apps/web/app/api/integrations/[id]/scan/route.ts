import { createSupabaseScan } from "@vibeguard/worker";
import { NextResponse } from "next/server";
import { problem } from "../../../../../lib/api";
import { getContext } from "../../../../../lib/context";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = getContext();
  try {
    return NextResponse.json({ id: await createSupabaseScan(ctx.db, ctx.queue, { integrationId: id }) }, { status: 201 });
  } catch (err) {
    return problem(400, "Gagal memulai scan", (err as Error).message);
  }
}
