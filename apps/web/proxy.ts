import { NextResponse, type NextRequest } from "next/server";
import { checkRequest, TOKEN_COOKIE } from "./lib/guard";

export function proxy(req: NextRequest) {
  const port = Number(process.env["VIBEGUARD_PORT"] ?? 4317);
  const decision = checkRequest({
    method: req.method,
    host: req.headers.get("host"),
    origin: req.headers.get("origin"),
    queryToken: req.nextUrl.searchParams.get("token"),
    cookieToken: req.cookies.get(TOKEN_COOKIE)?.value ?? null,
    expectedToken: process.env["VIBEGUARD_LOCAL_TOKEN"] ?? "",
    port,
    extraHosts: (process.env["VIBEGUARD_EXTRA_HOSTS"] ?? "").split(",").filter(Boolean),
  });
  if (decision.action === "allow") return NextResponse.next();
  if (decision.action === "set-cookie-and-redirect") {
    const clean = req.nextUrl.clone();
    clean.searchParams.delete("token");
    const res = NextResponse.redirect(clean);
    res.cookies.set(TOKEN_COOKIE, req.nextUrl.searchParams.get("token") ?? "", { httpOnly: true, sameSite: "strict", path: "/" });
    return res;
  }
  return new NextResponse(
    `<!doctype html><html lang="id"><meta charset="utf-8"><title>VibeGuard</title><body style="font:16px system-ui;max-width:560px;margin:80px auto;color:#171717"><h1 style="font-size:20px">Akses ditolak</h1><p>${decision.reason}</p><p style="color:#6b6b6b">Jalankan <code>pnpm --filter @vibeguard/web dev</code> (atau <code>npx @muhammadlim/vibeguard ui</code>) lalu buka tautan ber-token yang dicetak di terminal.</p></body></html>`,
    { status: decision.status, headers: { "content-type": "text/html; charset=utf-8" } },
  );
}

export const config = { matcher: "/((?!_next/static|_next/image|favicon.ico).*)" };
