import { randomBytes } from "node:crypto";

export type IdPrefix = "fnd" | "scn" | "prj" | "usr" | "int" | "ver" | "tok";

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789"; // 36 karakter
const LIMIT = 252; // kelipatan 36 terbesar ≤ 256 → tanpa bias modulo
const LENGTH = 20;

/** ID acak dari CSPRNG, tidak bisa ditebak (DATA_MODEL §1 butir 5, T10). */
export function newId(prefix: IdPrefix): string {
  let out = "";
  while (out.length < LENGTH) {
    for (const byte of randomBytes(32)) {
      if (byte >= LIMIT) continue; // rejection sampling
      out += ALPHABET[byte % 36];
      if (out.length === LENGTH) break;
    }
  }
  return `${prefix}_${out}`;
}
