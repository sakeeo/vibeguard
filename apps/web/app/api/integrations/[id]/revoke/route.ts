import { revokeIntegration } from "@vibeguard/supabase";
import { NextResponse } from "next/server";
import { problem } from "../../../../../lib/api";
import { getContext } from "../../../../../lib/context";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    revokeIntegration(getContext().db, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return problem(400, "Gagal mencabut", (err as Error).message);
  }
}
