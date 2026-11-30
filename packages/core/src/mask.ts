/**
 * Menyamarkan secret: 4 karakter awal + "…" + 4 karakter akhir; di bawah 12 karakter → "****" (FR-11).
 * Dihitung per code point supaya karakter multi-byte tidak terpotong.
 */
export function maskSecret(value: string): string {
  const chars = Array.from(value);
  if (chars.length < 12) return "****";
  return `${chars.slice(0, 4).join("")}…${chars.slice(-4).join("")}`;
}
