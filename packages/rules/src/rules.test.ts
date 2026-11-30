import type { CollectedPage } from "@vibeguard/collector";
import type { SafeResponse } from "@vibeguard/net";
import { describe, expect, it } from "vitest";
import { compareVersions } from "./rules/dependencies.js";
import { cookieFlagsRule, securityHeadersRule } from "./rules/config.js";
import { secretsRule } from "./rules/secrets.js";
import { rowCountFromContentRange, supabaseOpenTableRule } from "./rules/supabase.js";
import type { RuleFetch } from "./types.js";

const page = (over: Partial<CollectedPage> = {}): CollectedPage => ({
  url: "https://a.example/",
  finalUrl: "https://a.example/",
  status: 200,
  headers: {},
  html: "",
  scripts: [],
  cookies: [],
  blocked: [],
  truncated: false,
  ...over,
});
const noFetch: RuleFetch = async () => {
  throw new Error("tidak boleh ada request");
};

describe("compareVersions", () => {
  it.each([
    ["1.12.4", "1.6.3", 1],
    ["1.6.3", "1.12.4", -1],
    ["3.5.0", "3.5.0", 0],
    ["1.0", "1.0.1", -1],
    ["2.0.0-beta", "2.0.0", -1],
  ])("%s vs %s", (a, b, sign) => {
    expect(Math.sign(compareVersions(a, b))).toBe(sign);
  });
});

describe("detectLibraries", () => {
  it("versi dari nama file '.min' dinormalkan dan tidak menggandakan temuan", async () => {
    const { detectLibraries } = await import("./rules/dependencies.js");
    const repo = { jquery: { extractors: { filename: ["jquery-(§§version§§)(\\.min)?\\.js"], filecontent: ["/\\*! jQuery v(§§version§§)"] } } };
    const libs = detectLibraries(repo, [{ url: "https://a.example/js/jquery-1.12.4.min.js", content: "/*! jQuery v1.12.4 | x */" }]);
    expect(libs.map((l) => `${l.name}@${l.version}`)).toEqual(["jquery@1.12.4"]);
  });
});

describe("rowCountFromContentRange", () => {
  it.each([["0-0/42", 42], ["*/0", 0], ["*/*", undefined], [undefined, undefined]])("%s → %s", (v, n) => {
    expect(rowCountFromContentRange(v)).toBe(n);
  });
});

describe("secretsRule", () => {
  it("key berentropi rendah (pola berulang) tidak dilaporkan", async () => {
    const low = ["sk", "live", "ab".repeat(16)].join("_");
    expect(await secretsRule.run({ page: page({ scripts: [{ url: "https://a.example/x.js", content: low }] }), fetch: noFetch })).toEqual([]);
  });

  it("nilai secret mentah hanya ada di field secret (akan disamarkan normalizer)", async () => {
    const key = ["sk", "live", "Zq8Lr2Vn6Tb1Xc7Mw4Kp9Hd3Jf5Gs0Ay"].join("_");
    const [f] = await secretsRule.run({ page: page({ scripts: [{ url: "https://a.example/x.js", content: `k="${key}"` }] }), fetch: noFetch });
    expect(f?.secret).toBe(key);
    expect(JSON.stringify({ ...f, secret: undefined })).not.toContain(key);
  });
});

describe("supabaseOpenTableRule", () => {
  it("hanya memakai HEAD (isi baris tidak pernah diminta) dan butuh anon key", async () => {
    const methods: string[] = [];
    const fetch: RuleFetch = async (url, init) => {
      methods.push(init?.method ?? "GET");
      return { url, status: 206, headers: { "content-range": "0-0/5" }, setCookies: [], truncated: false, redirects: [] } as SafeResponse;
    };
    const ref = "abcdefghijklmnopqrst";
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const anon = `${b64({ alg: "HS256" })}.${b64({ ref, role: "anon" })}.c2lnbmF0dXJlc2lnbmF0dXJl`;
    const content = `createClient("https://${ref}.supabase.co","${anon}");db.from("users");`;
    const out = await supabaseOpenTableRule.run({ page: page({ scripts: [{ url: "https://a.example/x.js", content }] }), fetch });
    expect(methods).toEqual(["HEAD"]);
    expect(out[0]?.severity).toBe("critical");
    const noKey = await supabaseOpenTableRule.run({ page: page({ scripts: [{ url: null, content: `"https://${ref}.supabase.co" .from("users")` }] }), fetch });
    expect(noKey).toEqual([]);
  });
});

describe("header & cookie di HTTP biasa", () => {
  it("HSTS dan Secure tidak dituntut di http://", async () => {
    const p = page({
      url: "http://a.example/",
      finalUrl: "http://a.example/",
      headers: { "content-security-policy": "default-src 'self'", "x-content-type-options": "nosniff", "x-frame-options": "DENY" },
      cookies: [{ name: "session", secure: false, httpOnly: true, sameSite: "lax" }],
    });
    expect(await securityHeadersRule.run({ page: p, fetch: noFetch })).toEqual([]);
    expect(await cookieFlagsRule.run({ page: p, fetch: noFetch })).toEqual([]);
  });
});
