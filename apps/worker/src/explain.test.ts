import { openDb } from "@vibeguard/db";
import type { Finding } from "@vibeguard/core";
import { describe, expect, it } from "vitest";
import { explainFinding, llmConfigFromEnv, templateExplanation } from "./explain.js";

const finding: Finding = {
  id: "fnd_00000000000000000001",
  ruleId: "VG-SUPA-001",
  title: "Siapa pun bisa membaca tabel pelanggan_rahasia tanpa login",
  severity: "critical",
  owasp: ["A01:2025"],
  cwe: ["CWE-284"],
  source: "rule-engine",
  confidence: "firm",
  location: { url: "https://klien-rahasia.example.com/rest/v1/pelanggan_rahasia", dbObject: "public.pelanggan_rahasia" },
  evidence: "HEAD anon → 1234 baris terbaca",
  fingerprint: "a".repeat(64),
  remediation: { summary: "Aktifkan RLS" },
  status: "open",
};
const llm = { baseUrl: "https://llm.example/v1", apiKey: "kunci", model: "m" };

describe("explainFinding", () => {
  it("tanpa konfigurasi LLM → template, tanpa jaringan", async () => {
    let called = false;
    const e = await explainFinding(finding, { fetchImpl: (async () => { called = true; return new Response("{}"); }) as typeof fetch });
    expect(called).toBe(false);
    expect(e).toEqual(templateExplanation(finding));
    expect(e.generatedBy).toBe("template");
  });

  it("payload ke LLM tidak memuat URL target, bukti, nama tabel, atau fingerprint", async () => {
    let body = "";
    const fetchImpl = (async (_u: string, init: RequestInit) => {
      body = String(init.body);
      return new Response(JSON.stringify({ choices: [{ message: { content: "Data pelanggan bisa dibaca siapa saja." } }] }));
    }) as unknown as typeof fetch;
    const e = await explainFinding(finding, { llm, fetchImpl });
    expect(e).toMatchObject({ lay: "Data pelanggan bisa dibaca siapa saja.", generatedBy: "llm" });
    for (const leak of ["klien-rahasia", "pelanggan_rahasia", "1234", "a".repeat(64)]) expect(body).not.toContain(leak);
    expect(body).toContain("VG-SUPA-001");
  });

  it("LLM galat/timeout → template", async () => {
    const down = (async () => { throw new Error("offline"); }) as typeof fetch;
    expect((await explainFinding(finding, { llm, fetchImpl: down })).generatedBy).toBe("template");
    const bad = (async () => new Response("err", { status: 500 })) as typeof fetch;
    expect((await explainFinding(finding, { llm, fetchImpl: bad })).generatedBy).toBe("template");
  });

  it("hasil LLM di-cache per aturan+keparahan", async () => {
    const db = openDb(":memory:");
    let calls = 0;
    const fetchImpl = (async () => { calls += 1; return new Response(JSON.stringify({ choices: [{ message: { content: "teks" } }] })); }) as typeof fetch;
    await explainFinding(finding, { db, llm, fetchImpl });
    const again = await explainFinding({ ...finding, id: "fnd_00000000000000000002" }, { db, llm, fetchImpl });
    expect(calls).toBe(1);
    expect(again.lay).toBe("teks");
  });

  it("konfigurasi dari env hanya aktif bila ketiganya terisi", () => {
    expect(llmConfigFromEnv({ LLM_BASE_URL: "https://api.deepseek.com/", LLM_API_KEY: "k", LLM_MODEL: "deepseek-chat" } as NodeJS.ProcessEnv)).toEqual({ baseUrl: "https://api.deepseek.com", apiKey: "k", model: "deepseek-chat" });
    expect(llmConfigFromEnv({ LLM_API_KEY: "k" } as NodeJS.ProcessEnv)).toBeUndefined();
  });
});
