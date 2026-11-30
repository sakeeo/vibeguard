import { describe, expect, it } from "vitest";
import { checkDocker } from "./dev-check.mjs";

describe("checkDocker", () => {
  it("gagal dengan pesan jelas kalau Docker tidak ada", () => {
    const res = checkDocker(() => {
      throw new Error("spawn docker ENOENT");
    });
    expect(res).toEqual({
      ok: false,
      message:
        "Docker tidak ditemukan. Instal Docker Desktop/Engine lalu jalankan ulang pnpm dev:up.",
    });
  });

  it("gagal dengan pesan jelas kalau daemon Docker mati", () => {
    const res = checkDocker((args) => {
      if (args[0] === "info") throw new Error("Cannot connect to the Docker daemon");
      return "29.0.0";
    });
    expect(res.ok).toBe(false);
    expect(res.message).toContain("daemon Docker tidak berjalan");
  });

  it("lolos kalau docker dan compose tersedia", () => {
    expect(checkDocker(() => "ok")).toEqual({ ok: true });
  });
});
