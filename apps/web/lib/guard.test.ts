import { describe, expect, it } from "vitest";
import { checkRequest, type GuardInput } from "./guard.js";

const base: GuardInput = {
  method: "GET",
  host: "127.0.0.1:4317",
  origin: null,
  queryToken: null,
  cookieToken: "t".repeat(64),
  expectedToken: "t".repeat(64),
  port: 4317,
};

describe("checkRequest (ADR-0012)", () => {
  it("GET dengan cookie benar diizinkan; localhost & [::1] juga", () => {
    expect(checkRequest(base)).toEqual({ action: "allow" });
    expect(checkRequest({ ...base, host: "localhost:4317" })).toEqual({ action: "allow" });
    expect(checkRequest({ ...base, host: "[::1]:4317" })).toEqual({ action: "allow" });
  });

  it.each(["evil.example:4317", "127.0.0.1:80", "attacker.com", null])("Host %s ditolak (DNS rebinding)", (host) => {
    expect(checkRequest({ ...base, host })).toMatchObject({ action: "deny", status: 421 });
  });

  it("tanpa/dengan cookie salah → 401", () => {
    expect(checkRequest({ ...base, cookieToken: null })).toMatchObject({ action: "deny", status: 401 });
    expect(checkRequest({ ...base, cookieToken: "x".repeat(64) })).toMatchObject({ action: "deny", status: 401 });
  });

  it("token di URL benar → pasang cookie; salah → 401", () => {
    expect(checkRequest({ ...base, cookieToken: null, queryToken: "t".repeat(64) })).toEqual({ action: "set-cookie-and-redirect" });
    expect(checkRequest({ ...base, cookieToken: null, queryToken: "salah" })).toMatchObject({ action: "deny", status: 401 });
  });

  it("POST wajib Origin yang sama (CSRF)", () => {
    expect(checkRequest({ ...base, method: "POST", origin: "http://127.0.0.1:4317" })).toEqual({ action: "allow" });
    expect(checkRequest({ ...base, method: "POST", origin: null })).toMatchObject({ action: "deny", status: 403 });
    expect(checkRequest({ ...base, method: "POST", origin: "https://evil.example" })).toMatchObject({ action: "deny", status: 403 });
    expect(checkRequest({ ...base, method: "DELETE", origin: "http://localhost:4317" })).toMatchObject({ action: "deny", status: 403 });
  });

  it("token kosong di server → selalu ditolak", () => {
    expect(checkRequest({ ...base, expectedToken: "", cookieToken: "" })).toMatchObject({ action: "deny", status: 401 });
  });
});
