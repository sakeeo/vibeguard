import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

/** Kotak terenkripsi AES-256-GCM (ADR-0005/0015). Nilai mentah tidak pernah disimpan. */
export interface SecretBox {
  ciphertext: Buffer;
  iv: Buffer;
  authTag: Buffer;
  keyId: string;
}

/** `env` (CI), `keychain` (OS), atau `file` (fallback yang diberi peringatan). */
export type KeySource = "env" | "keychain" | "file";

export interface LocalKey {
  id: KeySource;
  key: Buffer;
  /** Diisi bila kunci tidak bisa ditaruh di keychain (ADR-0018 §5). */
  warning?: string;
}

/** Penyimpanan kunci yang bisa diganti di tes (keychain OS, atau tiruan). */
export interface KeyStore {
  get(): string | null;
  set(value: string): void;
  delete(): void;
}

export interface LoadKeyOptions {
  /** Ganti keychain OS, mis. `null` untuk menguji fallback file. */
  store?: KeyStore | null;
  /** Catat migrasi ke `audit_log` (ADR-0018 §3.4). */
  audit?: (action: string, scope: Record<string, unknown>) => void;
}

export function keyFromBase64(b64: string): Buffer {
  const key = Buffer.from(b64.trim(), "base64");
  if (key.length !== 32) throw new Error("VIBEGUARD_SECRET_KEY harus 32 byte (base64), mis. `openssl rand -base64 32`");
  return key;
}

/**
 * Keychain OS lewat `@napi-rs/keyring` (MIT, prebuilt): macOS Keychain, Windows Credential Manager,
 * Linux Secret Service. Di Linux penyimpanan dipatok ke Secret Service: fallback kernel keyring
 * (`keyutils`) hanya bertahan sampai reboot, sehingga kunci akan hilang dan data tidak terbaca.
 */
export function osKeyStore(): KeyStore | null {
  try {
    const req = createRequire(import.meta.url);
    const { Entry } = req("@napi-rs/keyring") as {
      Entry: new (
        service: string,
        account: string,
        options?: { linux?: { store?: string } },
      ) => { getPassword(): string | null; setPassword(value: string): void; deletePassword(): boolean };
    };
    const entry =
      process.platform === "linux"
        ? new Entry("vibeguard", "data-key", { linux: { store: "secret-service" } })
        : new Entry("vibeguard", "data-key");
    const store: KeyStore = {
      get: () => entry.getPassword(),
      set: (value) => entry.setPassword(value),
      delete: () => {
        entry.deletePassword();
      },
    };
    // `available()` harus memastikan keychain benar-benar bisa dibaca, bukan sekadar modulnya ada.
    store.get();
    return store;
  } catch {
    return null;
  }
}

function readFileKey(file: string): Buffer {
  return keyFromBase64(readFileSync(file, "utf8"));
}

/** Status kunci untuk `vibeguard doctor` dan halaman Pengaturan — tanpa membuat kunci baru. */
export function inspectLocalKey(
  dataDir: string,
  env: NodeJS.ProcessEnv = process.env,
  store: KeyStore | null | undefined = undefined,
): { source: KeySource | "none"; keychain: boolean; file: boolean; warning?: string } {
  const file = join(dataDir, "secret.key");
  if (env["VIBEGUARD_SECRET_KEY"]) return { source: "env", keychain: false, file: existsSync(file) };
  const s = store === undefined ? osKeyStore() : store;
  if (s) {
    try {
      if (s.get()) return { source: "keychain", keychain: true, file: existsSync(file) };
    } catch {
      // jatuh ke file
    }
  }
  if (existsSync(file)) {
    return {
      source: "file",
      keychain: false,
      file: true,
      warning: "Kunci disimpan di file, bukan keychain OS. Kunci ikut tersalin bila folder data di-backup.",
    };
  }
  return { source: "none", keychain: s !== null, file: false };
}

/**
 * Kunci lokal (ADR-0018): `VIBEGUARD_SECRET_KEY` → keychain OS → file `secret.key` (0600).
 * File lama dimigrasi ke keychain, diverifikasi dengan membacanya kembali, lalu dihapus.
 */
export function loadLocalKey(dataDir: string, env: NodeJS.ProcessEnv = process.env, opts: LoadKeyOptions = {}): LocalKey {
  const fromEnv = env["VIBEGUARD_SECRET_KEY"];
  if (fromEnv) return { id: "env", key: keyFromBase64(fromEnv) };

  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const file = join(dataDir, "secret.key");
  const store = opts.store === undefined ? osKeyStore() : opts.store;

  if (store) {
    try {
      const stored = store.get();
      if (stored) return { id: "keychain", key: keyFromBase64(stored) };

      if (existsSync(file)) {
        // Migrasi kunci lama: tulis dulu, verifikasi, baru hapus file (ADR-0018 §3).
        const key = readFileKey(file);
        const b64 = key.toString("base64");
        store.set(b64);
        if (store.get() !== b64) throw new Error("verifikasi keychain gagal");
        unlinkSync(file);
        opts.audit?.("key.migrated", { from: "file", to: "keychain" });
        return { id: "keychain", key };
      }

      const key = randomBytes(32);
      const b64 = key.toString("base64");
      store.set(b64);
      if (store.get() !== b64) throw new Error("verifikasi keychain gagal");
      return { id: "keychain", key };
    } catch (err) {
      // Keychain terkunci/tidak didukung: jangan gagal, pakai file dan beri peringatan.
      opts.audit?.("key.keychain_unavailable", { error: (err as Error).message });
    }
  }

  if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString("base64"), { mode: 0o600 });
  chmodSync(file, 0o600);
  return {
    id: "file",
    key: readFileKey(file),
    warning: store
      ? "Keychain OS tidak bisa dipakai; kunci disimpan di file. Kunci ikut tersalin bila folder data di-backup."
      : "Keychain OS tidak tersedia; kunci disimpan di file. Kunci ikut tersalin bila folder data di-backup.",
  };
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
