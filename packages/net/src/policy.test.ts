import { describe, expect, it } from "vitest";
import { isBlockedAddress, validateTargetUrl } from "./policy.js";

describe("isBlockedAddress (ADR-0004)", () => {
  it.each([
    "127.0.0.1", "127.255.255.254", "10.0.0.5", "172.16.0.1", "172.31.255.255", "192.168.1.1",
    "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "198.18.0.1", "192.0.0.8",
    "::1", "::", "fe80::1", "fc00::1", "fd12:3456::1", "ff02::1",
    "::ffff:127.0.0.1", "::ffff:169.254.169.254", "::ffff:7f00:1", "64:ff9b::a9fe:a9fe", "2002:7f00:1::",
    "fd00:ec2::254",
  ])("memblokir %s", (ip) => {
    expect(isBlockedAddress(ip)).toBe(true);
  });

  it.each(["93.184.216.34", "8.8.8.8", "1.1.1.1", "2606:4700:4700::1111", "::ffff:8.8.8.8", "172.32.0.1"])(
    "mengizinkan %s",
    (ip) => {
      expect(isBlockedAddress(ip)).toBe(false);
    },
  );

  it("string bukan IP dianggap terblokir (gagal tertutup)", () => {
    expect(isBlockedAddress("bukan-ip")).toBe(true);
  });
});

describe("validateTargetUrl", () => {
  it("menerima http/https publik dan membuang fragment", () => {
    expect(validateTargetUrl("https://App.Example.com/a?x=1#frag").toString()).toBe("https://app.example.com/a?x=1");
    expect(validateTargetUrl("http://example.com:80/").port).toBe("");
  });

  it.each([
    ["skema lain", "ftp://example.com/"],
    ["file", "file:///etc/passwd"],
    ["port non-standar", "https://example.com:8443/"],
    ["kredensial di URL", "https://user:pass@example.com/"],
    ["localhost", "http://localhost/"],
    ["subdomain localhost", "http://api.localhost/"],
    [".internal", "http://metadata.google.internal/"],
    [".local", "http://printer.local/"],
    ["IP loopback literal", "http://127.0.0.1/"],
    ["IP metadata", "http://169.254.169.254/latest/meta-data/"],
    ["IPv6 loopback", "http://[::1]/"],
    ["IP desimal (127.0.0.1)", "http://2130706433/"],
    ["IP heksadesimal", "http://0x7f000001/"],
    ["bukan URL", "bukan url"],
  ])("menolak %s", (_n, url) => {
    expect(() => validateTargetUrl(url)).toThrow(/URL target ditolak/);
  });
});

describe("isTargetRejected", () => {
  it("mengenali galat lewat nama (tahan duplikasi modul saat bundling)", async () => {
    const { isTargetRejected, TargetRejectedError } = await import("./policy.js");
    expect(isTargetRejected(new TargetRejectedError("x"))).toBe(true);
    const copy = Object.assign(new Error("URL target ditolak: x"), { name: "TargetRejectedError" });
    expect(isTargetRejected(copy)).toBe(true);
    expect(isTargetRejected(new Error("lain"))).toBe(false);
  });
});
