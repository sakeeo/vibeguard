import type { CollectedPage } from "@vibeguard/collector";

export interface Source {
  url: string;
  content: string;
}

/** Semua teks yang dikirim ke browser: HTML dokumen + skrip eksternal/inline. */
export function sources(page: CollectedPage): Source[] {
  return [
    { url: page.finalUrl, content: page.html },
    ...page.scripts.map((s) => ({ url: s.url ?? page.finalUrl, content: s.content })),
  ];
}

export function shannonEntropy(s: string): number {
  if (!s) return 0;
  const freq = new Map<string, number>();
  for (const c of s) freq.set(c, (freq.get(c) ?? 0) + 1);
  let h = 0;
  for (const n of freq.values()) {
    const p = n / s.length;
    h -= p * Math.log2(p);
  }
  return h;
}

export function decodeJwtPayload(jwt: string): Record<string, unknown> | undefined {
  const part = jwt.split(".")[1];
  if (!part) return undefined;
  try {
    const json = Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    const v = JSON.parse(json) as unknown;
    return typeof v === "object" && v !== null ? (v as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

export const JWT_RE = /eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;

/** Nama tabel/koleksi yang mengindikasikan data pribadi/uang (eskalasi ke Kritis). */
export const PII_NAME = /(user|profile|customer|pelanggan|member|account|akun|email|phone|telepon|no_hp|nik|ktp|address|alamat|order|pesanan|payment|pembayaran|invoice|transaction|transaksi|message|pesan|chat)/i;

export function unique<T>(xs: T[]): T[] {
  return [...new Set(xs)];
}

export function originOf(url: string): string {
  return new URL(url).origin;
}

/** Panjang array `key` pada body JSON; 0 bila bukan JSON. Isi tidak dikembalikan (FR-12). */
export function countJsonArray(body: Buffer | undefined, key: string): number {
  try {
    const v = (JSON.parse(body?.toString("utf8") ?? "{}") as Record<string, unknown>)[key];
    return Array.isArray(v) ? v.length : 0;
  } catch {
    return 0;
  }
}
