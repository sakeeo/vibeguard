import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Kotak terenkripsi AES-256-GCM (ADR-0005/0015). Nilai mentah tidak pernah disimpan. */
export interface SecretBox {
  ciphertext: Buffer;
  iv: Buffer;
  authTag: Buffer;
  keyId: string;
}

export interface LocalKey {
  id: string;
  key: Buffer;
}

export function keyFromBase64(b64: string): Buffer {
  const key = Buffer.from(b64.trim(), "base64");
  if (key.length !== 32) throw new Error("VIBEGUARD_SECRET_KEY harus 32 byte (base64), mis. `openssl rand -base64 32`");
  return key;
}

/**
 * Kunci lokal: VIBEGUARD_SECRET_KEY bila diisi; kalau tidak, file `secret.key` (0600) di folder data
 * dibuat sekali. Integrasi keychain OS menyusul (ADR-0015).
 */
export function loadLocalKey(dataDir: string, env: NodeJS.ProcessEnv = process.env): LocalKey {
  const fromEnv = env["VIBEGUARD_SECRET_KEY"];
  if (fromEnv) return { id: "env", key: keyFromBase64(fromEnv) };
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const file = join(dataDir, "secret.key");
  if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString("base64"), { mode: 0o600 });
  chmodSync(file, 0o600);
  return { id: "file", key: keyFromBase64(readFileSync(file, "utf8")) };
}

export function encryptSecret(plain: string, k: LocalKey): SecretBox {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", k.key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return { ciphertext, iv, authTag: cipher.getAuthTag(), keyId: k.id };
}

export function decryptSecret(box: SecretBox, k: LocalKey): string {
  const decipher = createDecipheriv("aes-256-gcm", k.key, box.iv);
  decipher.setAuthTag(box.authTag);
  return Buffer.concat([decipher.update(box.ciphertext), decipher.final()]).toString("utf8");
}
