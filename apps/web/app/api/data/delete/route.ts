import { NextResponse } from "next/server";
import { problem } from "../../../../lib/api";
import { getContext } from "../../../../lib/context";
import { deleteAllData } from "../../../../lib/data";

export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { confirm?: unknown } | null;
  if (b?.confirm !== "HAPUS") return problem(400, "Konfirmasi dibutuhkan", 'Kirim { "confirm": "HAPUS" }.');
  return NextResponse.json(deleteAllData(getContext().db));
}
