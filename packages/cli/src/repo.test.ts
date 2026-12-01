import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { scanRepo } from "./repo.js";

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
const rand = (n: number) => Array.from({ length: n }, (_, i) => "Ab3Xy9Qk7Lm2Pn5Rs8Tv1Wz4"[(i * 7) % 24]).join("");
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");

/** Buat repo tiruan. Secret dummy dirakit saat runtime (tidak ada pola secret di source). */
function repo(files: Record<string, string>): string {
  const d = mkdtempSync(join(tmpdir(), "vg-repo-"));
  dirs.push(d);
  for (const [p, c] of Object.entries(files)) {
    mkdirSync(dirname(join(d, p)), { recursive: true });
    writeFileSync(join(d, p), c);
  }
  return d;
}

const STRIPE = ["sk", "live", rand(32)].join("_");
const SERVICE_ROLE = `${b64({ alg: "HS256" })}.${b64({ ref: "abcdefghijklmnopqrst", role: "service_role" })}.${rand(30)}`;

const VULNERABLE = {
  "src/lib/pay.ts": `export const stripe = new Stripe("${STRIPE}");\n`,
  "src/components/Admin.tsx": `"use client";\nconst admin = createClient(url, "${SERVICE_ROLE}");\n`,
  "app/api/midtrans/notification/route.ts": `export async function POST(req: Request) {
  const body = await req.json();
  const { order_id, transaction_status, gross_amount } = body;
  if (transaction_status === "settlement") await supabase.from("orders").update({ status: "paid" }).eq("id", order_id);
  return Response.json({ ok: true });
}\n`,
  "app/checkout/success/page.tsx": `export default async function Page({ searchParams }) {
  if ((await searchParams).status === "success") await db.from("orders").update({ status: "paid" }).eq("id", (await searchParams).order);
  return <p>Lunas</p>;
}\n`,
  "app/api/chat/route.ts": `import OpenAI from "openai";\nconst ai = new OpenAI();\nexport async function POST(req: Request) {\n  const { prompt } = await req.json();\n  const r = await ai.chat.completions.create({ model: "gpt-4o-mini", messages: [{ role: "user", content: prompt }] });\n  return Response.json(r);\n}\n`,
  "node_modules/x/leak.js": `const k = "${STRIPE}";\n`,
};

const SAFE = {
  ".env.example": "STRIPE_SECRET_KEY=sk_live_your_key_here\nNEXT_PUBLIC_SUPABASE_ANON_KEY=\n",
  "app/api/midtrans/notification/route.ts": `import { createHash, timingSafeEqual } from "node:crypto";
export async function POST(req: Request) {
  const b = await req.json();
  const expected = createHash("sha512").update(b.order_id + b.status_code + b.gross_amount + process.env.MIDTRANS_SERVER_KEY).digest("hex");
  if (!timingSafeEqual(Buffer.from(expected), Buffer.from(b.signature_key))) return new Response("invalid", { status: 401 });
  await supabase.from("orders").update({ status: "paid" }).eq("id", b.order_id);
  return Response.json({ ok: true });
}\n`,
  "app/api/chat/route.ts": `import OpenAI from "openai";\nimport { Ratelimit } from "@upstash/ratelimit";\nexport async function POST(req: Request) {\n  const { data: { user } } = await supabase.auth.getUser();\n  if (!user) return new Response(null, { status: 401 });\n  const { success } = await ratelimit.limit(user.id);\n  if (!success) return new Response(null, { status: 429 });\n  return Response.json(await new OpenAI().chat.completions.create({ model: "m", messages: [] }));\n}\n`,
  "src/server/admin.ts": `const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!);\n`,
};

describe("scanRepo (CLI, offline)", () => {
  it("menemukan secret, service_role di klien, webhook tanpa verifikasi, status bayar dari klien, endpoint AI tanpa login", async () => {
    const r = await scanRepo(repo(VULNERABLE), { offline: true });
    const byRule = (id: string) => r.findings.filter((f) => f.ruleId === id);
    expect(byRule("VG-SEC-002").map((f) => f.location.file)).toEqual(["src/lib/pay.ts"]); // node_modules diabaikan
    expect(byRule("VG-SEC-002")[0]?.evidence).toMatch(/^sk_l…/);
    expect(byRule("VG-SUPA-005").map((f) => f.location.file)).toEqual(["src/components/Admin.tsx"]);
    expect(byRule("VG-PAY-001").map((f) => [f.location.file, f.confidence])).toEqual([["app/api/midtrans/notification/route.ts", "tentative"]]);
    expect(byRule("VG-PAY-002").map((f) => f.location.file)).toEqual(["app/checkout/success/page.tsx"]);
    expect(byRule("VG-AI-001").map((f) => [f.location.file, f.severity])).toEqual([["app/api/chat/route.ts", "high"]]);
    expect(JSON.stringify(r)).not.toContain(STRIPE);
    expect(r.findings.every((f) => typeof f.location.line === "number")).toBe(true);
    expect(r.runs.find((x) => x.name === "osv")?.status).toBe("skipped");
  });

  it("repo aman: tidak ada temuan", async () => {
    const r = await scanRepo(repo(SAFE), { offline: true });
    expect(r.findings).toEqual([]);
    expect(r.score.grade).toBe("A");
  });

  it(".vibeguardignore berisi fingerprint → temuan ditandai bukan masalah", async () => {
    const dir = repo(VULNERABLE);
    const first = await scanRepo(dir, { offline: true });
    const fp = first.findings.find((f) => f.ruleId === "VG-AI-001")?.fingerprint;
    writeFileSync(join(dir, ".vibeguardignore"), `# key uji\n${fp}\n`);
    const second = await scanRepo(dir, { offline: true });
    expect(second.findings.find((f) => f.fingerprint === fp)?.status).toBe("not_an_issue");
  });

  it("fingerprint stabil walau baris bergeser", async () => {
    const dir = repo({ "src/lib/pay.ts": `const s = "${STRIPE}";\n` });
    const a = (await scanRepo(dir, { offline: true })).findings[0]?.fingerprint;
    writeFileSync(join(dir, "src/lib/pay.ts"), `// komentar baru\n\nconst s = "${STRIPE}";\n`);
    expect((await scanRepo(dir, { offline: true })).findings[0]?.fingerprint).toBe(a);
  });
});

describe("scanRepo: webhook DOKU", () => {
  const handler = (verify: string) => `export async function POST(req: Request) {
  const body = await req.json();
  ${verify}
  if (body.transaction.status === "SUCCESS") await db.from("orders").update({ paid: true }).eq("invoice", body.order.invoice_number);
  return Response.json({ ok: true }); // doku notification
}\n`;
  it("tanpa verifikasi → VG-PAY-001; dengan pola resmi HMACSHA256= → aman", async () => {
    const bad = await scanRepo(repo({ "app/api/doku/notify/route.ts": handler("") }), { offline: true });
    expect(bad.findings.map((f) => f.ruleId)).toEqual(["VG-PAY-001"]);
    const ok = await scanRepo(repo({ "app/api/doku/notify/route.ts": handler('const expected = "HMACSHA256=" + hmacBase64(components, process.env.DOKU_SECRET_KEY); if (req.headers.get("Signature") !== expected) return new Response(null, { status: 401 });') }), { offline: true });
    expect(ok.findings).toEqual([]);
  });
});

describe("scanRepo: dependensi lewat OSV", () => {
  const lock = JSON.stringify({ lockfileVersion: 3, packages: { "": {}, "node_modules/lodash": { version: "4.17.20" }, "node_modules/react": { version: "19.3.1" } } });

  it("hanya nama+versi paket yang dikirim; celah → VG-DEP-002 dengan ID & versi perbaikan", async () => {
    const bodies: string[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      if (init?.body) bodies.push(String(init.body));
      if (String(url).endsWith("/querybatch")) return new Response(JSON.stringify({ results: [{ vulns: [{ id: "GHSA-35jh-r3h4-6jhm" }] }, {}] }));
      return new Response(JSON.stringify({ id: "GHSA-35jh-r3h4-6jhm", aliases: ["CVE-2021-23337"], database_specific: { severity: "HIGH", cwe_ids: ["CWE-94"] }, affected: [{ ranges: [{ events: [{ introduced: "0" }, { fixed: "4.17.21" }] }] }] }));
    }) as unknown as typeof fetch;
    const r = await scanRepo(repo({ "package-lock.json": lock, "src/a.ts": "export const a = 1;\n" }), { fetchImpl });
    const dep = r.findings.find((f) => f.ruleId === "VG-DEP-002");
    expect(dep).toMatchObject({ severity: "high", location: { file: "package-lock.json", component: "lodash@4.17.20" }, vuln: { fixedIn: "4.17.21" } });
    expect(dep?.vuln?.ids).toEqual(expect.arrayContaining(["CVE-2021-23337"]));
    expect(bodies.join("")).not.toContain("export const a"); // kode tidak dikirim
    expect(JSON.parse(bodies[0] ?? "{}").queries[0]).toEqual({ package: { name: "lodash", ecosystem: "npm" }, version: "4.17.20" });
  });

  it("OSV tidak terjangkau → status parsial, temuan lain tetap ada", async () => {
    const down = (async () => { throw new Error("offline"); }) as typeof fetch;
    const r = await scanRepo(repo({ "package-lock.json": lock, "src/lib/pay.ts": `const s = "${STRIPE}";\n` }), { fetchImpl: down });
    expect(r.partial).toBe(true);
    expect(r.runs.find((x) => x.name === "osv")?.status).toBe("failed");
    expect(r.findings.map((f) => f.ruleId)).toEqual(["VG-SEC-002"]);
  });
});
