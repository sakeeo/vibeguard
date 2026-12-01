import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  decryptSecret,
  encryptSecret,
  inspectLocalKey,
  keyFromBase64,
  loadLocalKey,
  type KeyStore,
} from "./crypto.js";

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
function dataDir(): string {
  const d = mkdtempSync(join(tmpdir(), "vg-key-"));
  dirs.push(d);
  return d;
}

/** Keychain tiruan: map kecil + opsi untuk meniru keychain terkunci. */
function fakeStore(initial?: string, opts: { failGet?: boolean; failSet?: boolean } = {}): KeyStore & { value: string | null } {
  const s = {
    value: initial ?? null,
    get() {
      if (opts.failGet) throw new Error("keychain terkunci");
      return s.value;
    },
    set(v: string) {
      if (opts.failSet) throw new Error("keychain terkunci");
      s.value = v;
    },
    delete() {
      s.value = null;
    },
  };
  return s;
}

describe("enkripsi kredensial lokal (AES-256-GCM)", () => {
  const key = { id: "env" as const, key: randomBytes(32) };
  it("round-trip; ciphertext tidak memuat plaintext", () => {
    const box = encryptSecret("postgres://u:rahasia@h/db", key);
    expect(box.ciphertext.toString("utf8")).not.toContain("rahasia");
    expect(decryptSecret(box, key)).toBe("postgres://u:rahasia@h/db");
  });
  it("kunci salah atau data diubah → gagal", () => {
    const box = encryptSecret("x".repeat(20), key);
    expect(() => decryptSecret(box, { id: "env", key: randomBytes(32) })).toThrow();
    const tampered = { ...box, ciphertext: Buffer.from(box.ciphertext.map((b, i) => (i === 0 ? b ^ 1 : b))) };
    expect(() => decryptSecret(tampered, key)).toThrow();
  });
  it("kunci dari base64 harus tepat 32 byte", () => {
    expect(keyFromBase64(randomBytes(32).toString("base64")).length).toBe(32);
    expect(() => keyFromBase64(randomBytes(16).toString("base64"))).toThrow(/32 byte/);
  });
});

describe("kunci lokal: keychain OS dengan fallback file (ADR-0018)", () => {
  it("env menang dan tidak membuat file atau menyentuh keychain", () => {
    const d = dataDir();
    const store = fakeStore();
    const b64 = randomBytes(32).toString("base64");
    const k = loadLocalKey(d, { VIBEGUARD_SECRET_KEY: b64 }, { store });
    expect(k.id).toBe("env");
    expect(store.value).toBeNull();
    expect(existsSync(join(d, "secret.key"))).toBe(false);
  });

  it("pemasangan baru: kunci masuk keychain, tidak ada secret.key", () => {
    const d = dataDir();
    const store = fakeStore();
    const k = loadLocalKey(d, {}, { store });
    expect(k.id).toBe("keychain");
    expect(existsSync(join(d, "secret.key"))).toBe(false);
    // pemanggilan berikutnya membaca kunci yang sama
    expect(loadLocalKey(d, {}, { store }).key.equals(k.key)).toBe(true);
  });

  it("kunci lama di file dimigrasi, diverifikasi, lalu file dan audit dicatat", () => {
    const d = dataDir();
    const b64 = randomBytes(32).toString("base64");
    writeFileSync(join(d, "secret.key"), b64);
    const store = fakeStore();
    const audit: { action: string }[] = [];
    const k = loadLocalKey(d, {}, { store, audit: (action) => audit.push({ action }) });
    expect(k.id).toBe("keychain");
    expect(store.value).toBe(b64);
    expect(existsSync(join(d, "secret.key"))).toBe(false);
    expect(audit.map((a) => a.action)).toContain("key.migrated");
  });

  it("keychain gagal → tetap jalan dengan file dan memberi peringatan", () => {
    const d = dataDir();
    const k = loadLocalKey(d, {}, { store: fakeStore(undefined, { failGet: true }) });
    expect(k.id).toBe("file");
    expect(k.warning).toMatch(/keychain/i);
    expect(existsSync(join(d, "secret.key"))).toBe(true);
  });

  it("tidak ada keychain (headless/WSL) → fallback file tanpa error", () => {
    const d = dataDir();
    const k = loadLocalKey(d, {}, { store: null });
    expect(k.id).toBe("file");
    expect(k.warning).toMatch(/tidak tersedia/i);
  });

  it("verifikasi keychain gagal → file tidak dihapus", () => {
    const d = dataDir();
    const b64 = randomBytes(32).toString("base64");
    writeFileSync(join(d, "secret.key"), b64);
    const store = fakeStore();
    store.set = () => undefined; // tulis seolah berhasil, tetapi tidak tersimpan
    const k = loadLocalKey(d, {}, { store });
    expect(k.id).toBe("file");
    expect(existsSync(join(d, "secret.key"))).toBe(true);
    expect(readFileSync(join(d, "secret.key"), "utf8")).toBe(b64);
  });

  it("inspectLocalKey melaporkan sumber tanpa membuat kunci", () => {
    const d = dataDir();
    expect(inspectLocalKey(d, {}, fakeStore()).source).toBe("none");
    expect(existsSync(join(d, "secret.key"))).toBe(false);
    const b64 = randomBytes(32).toString("base64");
    writeFileSync(join(d, "secret.key"), b64);
    expect(inspectLocalKey(d, {}, fakeStore()).source).toBe("file");
    expect(inspectLocalKey(d, {}, fakeStore(b64)).source).toBe("keychain");
    expect(inspectLocalKey(d, { VIBEGUARD_SECRET_KEY: b64 }, fakeStore()).source).toBe("env");
  });
});
