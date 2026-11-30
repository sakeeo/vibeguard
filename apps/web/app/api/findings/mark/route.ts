import { markFinding } from "@vibeguard/worker";
import { NextResponse } from "next/server";
import { problem } from "../../../../lib/api";
import { getContext } from "../../../../lib/context";

const STATUSES = new Set(["open", "not_an_issue", "accepted_risk"]);

export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b["scanId"] !== "string" || typeof b["fingerprint"] !== "string" || typeof b["reason"] !== "string" || !STATUSES.has(String(b["status"]))) {
    return problem(400, "Data tidak lengkap");
  }
  try {
    markFinding(getContext().db, { scanId: b["scanId"], fingerprint: b["fingerprint"], status: b["status"] as "open", reason: b["reason"] });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return problem(400, "Gagal menandai", (err as Error).message);
  }
}
