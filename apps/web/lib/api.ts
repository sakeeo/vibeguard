import { NextResponse } from "next/server";

/** Galat API berformat RFC 9457 (INTERFACE_CONTRACT §5). */
export function problem(status: number, title: string, detail?: string) {
  return NextResponse.json({ type: "about:blank", title, status, ...(detail ? { detail } : {}) }, { status, headers: { "content-type": "application/problem+json" } });
}
