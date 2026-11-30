import { NextResponse } from "next/server";
import { problem } from "../../../../lib/api";
import { getContext } from "../../../../lib/context";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = getContext().db.prepare("select id, status, grade, error_code from scans where id = ?").get(id);
  return row ? NextResponse.json(row) : problem(404, "Scan tidak ditemukan", "Mungkin sudah terhapus karena masa simpan 90 hari.");
}
