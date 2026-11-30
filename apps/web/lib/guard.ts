import { timingSafeEqual } from "node:crypto";

export const TOKEN_COOKIE = "vg_token";

export interface GuardInput {
  method: string;
  host: string | null;
  origin: string | null;
  /** ?token= di URL (sekali pakai dari tautan terminal). */
  queryToken: string | null;
  cookieToken: string | null;
  expectedToken: string;
  port: number;
  /** Host tambahan yang diizinkan (mis. saat --host 0.0.0.0 dengan nama mesin). */
  extraHosts?: string[];
}

export type GuardDecision =
  | { action: "allow" }
  | { action: "set-cookie-and-redirect" }
  | { action: "deny"; status: 401 | 403 | 421; reason: string };

function safeEqual(a: string | null, b: string): boolean {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Proteksi dashboard lokal (ADR-0012): bukan sistem akun.
 * - Host harus localhost/127.0.0.1/[::1] dengan port dashboard → tolak DNS rebinding.
 * - Token lokal wajib (cookie HttpOnly SameSite=Strict, diberikan lewat tautan ?token= dari terminal).
 * - Aksi (selain GET/HEAD) wajib Origin yang sama → tolak CSRF dari situs lain di browser yang sama.
 */
export function checkRequest(i: GuardInput): GuardDecision {
  const allowedHosts = new Set([`127.0.0.1:${i.port}`, `localhost:${i.port}`, `[::1]:${i.port}`, ...(i.extraHosts ?? [])]);
  if (!i.host || !allowedHosts.has(i.host.toLowerCase())) {
    return { action: "deny", status: 421, reason: "Host tidak dikenal (perlindungan DNS rebinding)." };
  }
  if (!i.expectedToken) return { action: "deny", status: 401, reason: "Token lokal belum disiapkan. Jalankan lewat perintah vibeguard." };
  if (i.queryToken !== null) {
    return safeEqual(i.queryToken, i.expectedToken)
      ? { action: "set-cookie-and-redirect" }
      : { action: "deny", status: 401, reason: "Token di tautan tidak cocok. Buka tautan terbaru dari terminal." };
  }
  if (!safeEqual(i.cookieToken, i.expectedToken)) {
    return { action: "deny", status: 401, reason: "Buka VibeGuard lewat tautan yang dicetak di terminal." };
  }
  const method = i.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    if (!i.origin || i.origin.toLowerCase() !== `http://${i.host.toLowerCase()}`) {
      return { action: "deny", status: 403, reason: "Origin tidak cocok (perlindungan CSRF)." };
    }
  }
  return { action: "allow" };
}
