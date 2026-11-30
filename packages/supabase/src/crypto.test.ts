import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, keyFromBase64 } from "./crypto.js";

describe("enkripsi kredensial lokal (AES-256-GCM)", () => {
  const key = { id: "k1", key: randomBytes(32) };
  it("round-trip; ciphertext tidak memuat plaintext", () => {
    const box = encryptSecret("postgres://u:rahasia@h/db", key);
    expect(box.ciphertext.toString("utf8")).not.toContain("rahasia");
    expect(decryptSecret(box, key)).toBe("postgres://u:rahasia@h/db");
  });
  it("kunci salah atau data diubah → gagal", () => {
    const box = encryptSecret("x".repeat(20), key);
    expect(() => decryptSecret(box, { id: "k1", key: randomBytes(32) })).toThrow();
    const tampered = { ...box, ciphertext: Buffer.from(box.ciphertext.map((b, i) => (i === 0 ? b ^ 1 : b))) };
    expect(() => decryptSecret(tampered, key)).toThrow();
  });
  it("kunci dari base64 harus tepat 32 byte", () => {
    expect(keyFromBase64(randomBytes(32).toString("base64")).length).toBe(32);
    expect(() => keyFromBase64(randomBytes(16).toString("base64"))).toThrow(/32 byte/);
  });
});
