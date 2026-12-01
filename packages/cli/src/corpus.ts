import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { collectPage, launchBrowser } from "@vibeguard/collector";
import { createSafeFetcher } from "@vibeguard/net";
import { webRules } from "@vibeguard/rules";

/** Sumber kasus yang diizinkan ADR-0019. S4 (aplikasi pihak ketiga) sengaja tidak ada. */
export const CORPUS_SOURCES = ["S1", "S2", "S3"] as const;
export type CorpusSource = (typeof CORPUS_SOURCES)[number];

export interface RecordOptions {
  name: string;
  outDir: string;
  source: CorpusSource;
  origin: string;
  labelledBy: string;
  notes?: string;
}

const JWT = /eyJ[A-Za-z0-9_-]{5,}\.eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/g;

function jwtPlaceholder(token: string): string {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as { role?: string };
    if (payload.role === "service_role") return "{{SERVICE_ROLE_JWT:corpus}}";
    if (payload.role === "anon") return "{{ANON_JWT:corpus}}";
    if (payload.role === "authenticated") return "{{AUTH_JWT:corpus}}";
  } catch {
    // bukan JWT yang bisa dibaca → placeholder umum
  }
  return "{{JWT:corpus}}";
}

/**
 * Samarkan nilai asli sebelum masuk repo (ADR-0019 §2):
 * domain → `<nama>.corpus.test`, secret → placeholder yang formatnya sama, email → contoh.
 * Nilai seperti password, token, dan cookie tidak pernah ditulis apa adanya.
 */
export function sanitizeText(text: string, host: string, name: string): string {
  let out = text
    .replace(JWT, (m) => jwtPlaceholder(m))
    .replace(/\bsb_secret_[A-Za-z0-9_-]{10,}/g, "{{SB_SECRET}}")
    .replace(/\bsb_publishable_[A-Za-z0-9_-]{10,}/g, "{{SB_PUBLISHABLE}}")
    .replace(/\bsk-ant-api03-[A-Za-z0-9_-]{20,}/g, "{{ANTHROPIC_KEY}}")
    .replace(/\bsk-proj-[A-Za-z0-9_-]{20,}/g, "{{OPENAI_KEY}}")
    .replace(/\bsk_live_[A-Za-z0-9]{20,}/g, "{{STRIPE_SECRET}}")
    .replace(/\bAKIA[0-9A-Z]{16}\b/g, "{{AWS_KEY}}")
    .replace(/\bMid-server-[A-Za-z0-9_-]{10,}/g, "{{MIDTRANS_SERVER}}")
    .replace(/\bxnd_production_[A-Za-z0-9_-]{10,}/g, "{{XENDIT_PROD}}")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "user@example.test");
  // Domain asli (dengan dan tanpa skema) tidak boleh tersisa di fixture.
  out = out.replaceAll(`https://${host}`, `https://${name}.corpus.test`).replaceAll(`http://${host}`, `https://${name}.corpus.test`);
  out = out.replaceAll(host, `${name}.corpus.test`);
  // Ref proyek Supabase/Firebase juga identitas pemilik: ganti dengan ref netral.
  out = out
    .replace(/https:\/\/([a-z0-9-]+)\.supabase\.co/gi, "https://corpus.supabase.co")
    .replace(/https:\/\/([a-z0-9-]+)\.firebaseio\.com/gi, "https://corpus.firebaseio.com")
    .replace(/https:\/\/([a-z0-9-]+)\.firebaseapp\.com/gi, "https://corpus.firebaseapp.com");
  return out;
}

/** Deteksi sisa nilai yang berbau secret; dipakai tes dan `corpus validate`. */
export function findResidualSecrets(text: string): string[] {
  const found: string[] = [];
  if (JWT.test(text)) found.push("JWT");
  JWT.lastIndex = 0;
  for (const [label, re] of [
    ["sb_secret", /\bsb_secret_[A-Za-z0-9_-]{10,}/],
    ["sk-ant", /\bsk-ant-api03-[A-Za-z0-9_-]{20,}/],
    ["sk-proj", /\bsk-proj-[A-Za-z0-9_-]{20,}/],
    ["stripe", /\bsk_live_[A-Za-z0-9]{20,}/],
    ["aws", /\bAKIA[0-9A-Z]{16}\b/],
    ["midtrans", /\bMid-server-[A-Za-z0-9_-]{10,}/],
    ["xendit", /\bxnd_production_[A-Za-z0-9_-]{10,}/],
  ] as const) {
    if (re.test(text)) found.push(label);
  }
  return found;
}

function redactHeaders(headers: Record<string, string>, host: string, name: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    const key = k.toLowerCase();
    if (key === "set-cookie" || key === "cookie" || key === "authorization") continue;
    out[key] = sanitizeText(v, host, name);
  }
  return out;
}

/** Rekam scan satu URL milik sendiri menjadi fixture + metadata yang belum dilabeli. */
export async function recordCase(url: string, opts: RecordOptions): Promise<{ dir: string; requests: number }> {
  const fetcher = createSafeFetcher();
  const target = fetcher.validate(url).toString();
  const host = new URL(target).host;
  const browser = await launchBrowser();
  try {
    const page = await collectPage(target, { browser, fetcher });
    const network: Record<string, { status: number; headers?: Record<string, string>; body?: string }> = {};
    let requests = 0;
    const recordingFetch = async (u: string, init?: { method?: "GET" | "HEAD"; headers?: Record<string, string> }) => {
      const res = await fetcher.fetch(u, init);
      requests += 1;
      if (new URL(res.url).host !== host || res.status >= 400) return res;
      const text = Buffer.isBuffer(res.body) ? res.body.toString("utf8") : "";
      network[`${init?.method ?? "GET"} ${res.url}`] = {
        status: res.status,
        headers: redactHeaders(res.headers, host, opts.name),
        body: sanitizeText(text.slice(0, 100_000), host, opts.name),
      };
      return res;
    };
    // Jalankan aturan untuk merekam request pasif yang relevan (CORS, endpoint). Galat aturan diabaikan:
    // label kebenaran tetap ditentukan manusia saat meninjau `expect`.
    for (const rule of webRules()) {
      try {
        await rule.run({ page, fetch: recordingFetch });
      } catch {
        // rekaman tetap berguna tanpa aturan ini
      }
    }

    const fixture = {
      description: `Kasus ${opts.source} direkam ${new Date().toISOString().slice(0, 10)}; label menunggu peninjauan manusia.`,
      page: {
        url: sanitizeText(page.finalUrl, host, opts.name),
        status: page.status,
        headers: redactHeaders(page.headers, host, opts.name),
        html: sanitizeText(page.html.slice(0, 500_000), host, opts.name),
        scripts: page.scripts.map((s) => ({
          url: s.url ? sanitizeText(s.url, host, opts.name) : null,
          content: sanitizeText(s.content, host, opts.name),
        })),
        setCookies: page.cookies.map(
          (c) => `${c.name}=redacted;${c.secure ? " Secure;" : ""}${c.httpOnly ? " HttpOnly;" : ""}${c.sameSite ? ` SameSite=${c.sameSite}` : ""}`,
        ),
      },
      network,
      expect: { present: [], absent: [] },
    };

    const text = JSON.stringify(fixture, null, 2);
    const residual = findResidualSecrets(text);
    if (residual.length > 0) throw new Error(`Penyamaran gagal, nilai sensitif tersisa: ${residual.join(", ")}. Kasus tidak ditulis.`);

    const dir = join(opts.outDir, opts.name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "fixture.json"), text + "\n");
    writeFileSync(
      join(dir, "metadata.json"),
      JSON.stringify(
        {
          source: opts.source,
          origin: opts.origin,
          recordedAt: new Date().toISOString(),
          labelledBy: opts.labelledBy,
          notes: opts.notes ?? "",
          status: "needs-label",
        },
        null,
        2,
      ) + "\n",
    );
    return { dir, requests };
  } finally {
    await browser.close();
    await fetcher.close();
  }
}

export interface CorpusValidation {
  cases: number;
  real: number;
  labelled: number;
  skipped: number;
  errors: string[];
}

/**
 * Periksa metadata wajib ADR-0019 dan pastikan tidak ada nilai asli yang lolos.
 * Folder tanpa metadata = fixture sintetis lama: dilewati, tidak dihitung sebagai kasus nyata.
 * Kasus berstatus `needs-label` boleh ada, tetapi belum dihitung untuk angka README.
 */
export function validateCorpus(dir: string): CorpusValidation {
  const errors: string[] = [];
  let cases = 0;
  let real = 0;
  let labelled = 0;
  let skipped = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith("_")) continue;
    cases += 1;
    const base = join(dir, entry.name);
    const metaFile = join(base, "metadata.json");
    if (!existsSync(metaFile)) {
      skipped += 1;
      continue;
    }
    real += 1;
    const fixFile = join(base, "fixture.json");
    let fixtureText: string;
    try {
      fixtureText = readFileSync(fixFile, "utf8");
    } catch {
      errors.push(`${entry.name}: fixture.json tidak ada`);
      continue;
    }
    for (const s of findResidualSecrets(fixtureText)) errors.push(`${entry.name}: nilai sensitif tersisa (${s})`);
    let meta: Record<string, unknown>;
    try {
      meta = JSON.parse(readFileSync(metaFile, "utf8")) as Record<string, unknown>;
    } catch {
      errors.push(`${entry.name}: metadata.json bukan JSON`);
      continue;
    }
    for (const field of ["source", "origin", "recordedAt", "labelledBy"] as const) {
      if (typeof meta[field] !== "string" || (meta[field] as string).trim() === "") errors.push(`${entry.name}: metadata.${field} wajib diisi`);
    }
    if (typeof meta["source"] === "string" && !CORPUS_SOURCES.includes(meta["source"] as CorpusSource)) errors.push(`${entry.name}: source harus S1, S2, atau S3`);
    if (typeof meta["recordedAt"] === "string" && Number.isNaN(Date.parse(meta["recordedAt"] as string))) errors.push(`${entry.name}: recordedAt bukan tanggal ISO`);
    if (meta["status"] === "labelled") {
      labelled += 1;
      try {
        const expect = (JSON.parse(fixtureText) as { expect?: { present?: unknown[]; absent?: unknown[] } }).expect;
        if (!expect || ((expect.present?.length ?? 0) === 0 && (expect.absent?.length ?? 0) === 0)) {
          errors.push(`${entry.name}: sudah dilabeli tetapi expect kosong`);
        }
      } catch {
        errors.push(`${entry.name}: fixture.json bukan JSON`);
      }
    }
  }
  return { cases, real, labelled, skipped, errors };
}
