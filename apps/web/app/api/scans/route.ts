import { isTargetRejected } from "@vibeguard/net";
import { createScan, isConsentRequired } from "@vibeguard/worker";
import { NextResponse } from "next/server";
import { problem } from "../../../lib/api";
import { getContext } from "../../../lib/context";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { url?: unknown; consent?: unknown } | null;
  if (!body || typeof body.url !== "string" || body.url.length > 2048) return problem(400, "URL wajib diisi");
  const ctx = getContext();
  try {
    const id = await createScan(ctx.db, ctx.queue, { url: body.url.trim(), consent: body.consent === true, validate: ctx.fetcher.validate });
    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    if (isConsentRequired(err)) return problem(400, "Persetujuan dibutuhkan", (err as Error).message);
    if (isTargetRejected(err)) return problem(400, "URL ditolak", (err as Error).message);
    throw err;
  }
}
