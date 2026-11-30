import { createHash } from "node:crypto";
import type { Finding } from "./schema/types.gen.js";

type Location = Finding["location"];

function normalizeUrl(raw: string): string {
  try {
    const u = new URL(raw);
    let path = u.pathname.replace(/\/+$/, "");
    if (path === "") path = "/";
    return `${u.protocol}//${u.host.toLowerCase()}${path}`;
  } catch {
    return raw.trim();
  }
}

function normalizeFile(raw: string): string {
  return raw.replace(/\\/g, "/").replace(/^(\.\/)+/, "");
}

/** Lokasi ternormalisasi untuk fingerprint. Nomor baris/kolom sengaja diabaikan (INTERFACE_CONTRACT §1.3). */
export function normalizeLocation(loc: Location): string {
  const parts: string[] = [];
  if (loc.url !== undefined) parts.push(normalizeUrl(loc.url));
  if (loc.file !== undefined) parts.push(normalizeFile(loc.file));
  if (loc.dbObject !== undefined) parts.push(loc.dbObject);
  if (loc.component !== undefined) parts.push(loc.component);
  return parts.join("|");
}

/** sha256(ruleId | lokasi ternormalisasi | bukti ternormalisasi), hex 64. */
export function fingerprint(ruleId: string, loc: Location, maskedEvidence?: string): string {
  const evidence = (maskedEvidence ?? "").trim().replace(/\s+/g, " ");
  return createHash("sha256").update(`${ruleId}|${normalizeLocation(loc)}|${evidence}`).digest("hex");
}
