import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchBrowser, type BrowserHandle, type CollectedPage } from "@vibeguard/collector";
import { validateScanResult } from "@vibeguard/core";
import { openDb, type Db } from "@vibeguard/db";
import { createSafeFetcher, DomainRateLimiter } from "@vibeguard/net";
import { createQueue, type Queue } from "@vibeguard/queue";
import { webRules } from "@vibeguard/rules";
import type { RawFinding } from "@vibeguard/scanner";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createScan, getScanResult, markFinding } from "./scans.js";
import { startWorker, type WebRule } from "./worker.js";

// Key dummy dirakit saat runtime supaya pola secret tidak ada di source (push protection).
const SECRET = ["sk", "live", "ABCDEFGHIJKLMNOPQRSTUVWX1234"].join("_");
let server: Server;
let port = 0;
let browser: BrowserHandle;
let dir: string;
let db: Db;
let queue: Queue;
let stopWorker: (() => Promise<void>) | undefined;

beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === "/") return void res.writeHead(200, { "content-type": "text/html" }).end('<html><script src="/app.js"></script></html>');
    if (req.url === "/app.js") return void res.writeHead(200, { "content-type": "application/javascript" }).end(`const k="${SECRET}";`);
    res.writeHead(404).end();
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as AddressInfo).port;
  browser = await launchBrowser();
});
afterAll(async () => {
  await browser.close();
  await new Promise<void>((r) => server.close(() => r()));
});
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "vg-worker-"));
  db = openDb(join(dir, "vibeguard.db"));
  queue = createQueue(db, { pollIntervalMs: 20, retryDelayMs: 0, jobTimeoutMs: 30_000 });
});
afterEach(async () => {
  await stopWorker?.();
  await queue.stop();
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const fetcher = (resolveTo = "127.0.0.1") =>
  createSafeFetcher({
    resolver: async () => [{ address: resolveTo, family: 4 }],
    allowAddressForTests: (ip) => ip === "127.0.0.1",
    allowPortForTests: port,
    rateLimiter: new DomainRateLimiter(0),
    timeoutMs: 5_000,
  });

/** Aturan uji: cari pola secret Stripe di skrip. Aturan sungguhan datang di Fase 3. */
const secretRule: WebRule = {
  id: "VG-SEC-001",
  async run({ page }: { page: CollectedPage }): Promise<RawFinding[]> {
    return page.scripts.flatMap((s) => {
      const m = /sk_live_[0-9A-Za-z]{24,}/.exec(s.content);
      return m
        ? [{
            ruleId: "VG-SEC-001",
            title: "Secret di bundle frontend",
            severity: "critical" as const,
            owasp: ["A04:2025"],
            cwe: ["CWE-798"],
            source: "rule-engine" as const,
            location: { url: s.url ?? page.finalUrl },
            secret: m[0],
            remediation: { summary: "Rotasi key dan pindahkan ke server" },
          }]
        : [];
    });
  },
};
const brokenRule: WebRule = { id: "VG-HDR-001", run: async () => { throw new Error("bug aturan"); } };

const waitStatus = async (scanId: string, ms = 60_000) => {
  const start = Date.now();
  for (;;) {
    const row = db.prepare("select status from scans where id = ?").get(scanId) as { status: string };
    if (!["queued", "running"].includes(row.status)) return row.status;
    if (Date.now() - start > ms) throw new Error("scan tidak selesai");
    await new Promise((r) => setTimeout(r, 100));
  }
};

describe("pipeline scan pasif end-to-end", () => {
  it("URL → collector → aturan → normalisasi → skor → SQLite → ScanResult valid", async () => {
    const f = fetcher();
    stopWorker = startWorker({ db, queue, browser, fetcher: f, rules: [secretRule] }).stop;
    const scanId = await createScan(db, queue, { url: `http://app.example:${port}/`, consent: true, validate: f.validate });
    expect(await waitStatus(scanId)).toBe("completed");

    const result = getScanResult(db, scanId);
    const v = validateScanResult(result);
    expect(v.ok ? [] : v.errors).toEqual([]);
    expect(result.score).toEqual({ grade: "D", points: 60, formulaVersion: "1.0" });
    expect(result.counts.critical).toBe(1);
    expect(result.findings[0]?.evidence).toBe("sk_l…1234");
    // secret mentah tidak pernah masuk database
    const dump = JSON.stringify(db.prepare("select * from findings").all()) + JSON.stringify(db.prepare("select * from audit_log").all());
    expect(dump).not.toContain(SECRET);
    expect((db.prepare("select action from audit_log order by id").all() as { action: string }[]).map((r) => r.action)).toEqual([
      "scan.create",
      "scan.complete",
    ]);
  });

  it("aturan web asli lewat Chromium: secret + header hilang terdeteksi, secret tersamar", async () => {
    const f = fetcher();
    stopWorker = startWorker({ db, queue, browser, fetcher: f, rules: webRules() }).stop;
    const scanId = await createScan(db, queue, { url: `http://app.example:${port}/`, consent: true, validate: f.validate });
    expect(await waitStatus(scanId)).toBe("completed");
    const r = getScanResult(db, scanId);
    const ids = r.findings.map((x) => x.ruleId).sort();
    expect(ids).toEqual(["VG-HDR-001", "VG-SEC-001"]);
    expect(r.findings.find((x) => x.ruleId === "VG-SEC-001")?.evidence).toBe("sk_l…1234");
    expect(r.score?.grade).toBe("D");
  });

  it("tanda 'bukan masalah' berlaku pada scan ulang dan tidak dihitung ke skor", async () => {
    const f = fetcher();
    stopWorker = startWorker({ db, queue, browser, fetcher: f, rules: [secretRule] }).stop;
    const target = `http://app.example:${port}/`;
    const first = await createScan(db, queue, { url: target, consent: true, validate: f.validate });
    await waitStatus(first);
    const fp = getScanResult(db, first).findings[0]!.fingerprint;
    markFinding(db, { scanId: first, fingerprint: fp, status: "not_an_issue", reason: "key uji, bukan produksi" });

    const second = await createScan(db, queue, { url: target, consent: true, validate: f.validate });
    await waitStatus(second);
    const r = getScanResult(db, second);
    expect(r.findings[0]?.status).toBe("not_an_issue");
    expect(r.score?.grade).toBe("A");
  });

  it("aturan yang error → scan parsial, temuan lain tetap ada", async () => {
    const f = fetcher();
    stopWorker = startWorker({ db, queue, browser, fetcher: f, rules: [secretRule, brokenRule] }).stop;
    const scanId = await createScan(db, queue, { url: `http://app.example:${port}/`, consent: true, validate: f.validate });
    expect(await waitStatus(scanId)).toBe("partial");
    const r = getScanResult(db, scanId);
    expect(r.findings).toHaveLength(1);
    expect(r.tools.find((t) => t.name === "rule-engine")?.status).toBe("failed");
  });

  it("tanpa persetujuan atau URL internal → ditolak sebelum masuk antrian", async () => {
    const f = fetcher();
    await expect(createScan(db, queue, { url: `http://app.example:${port}/`, consent: false, validate: f.validate })).rejects.toThrow(/izin/);
    await expect(createScan(db, queue, { url: "http://169.254.169.254/", consent: true, validate: f.validate })).rejects.toThrow(/ditolak/);
    expect(db.prepare("select count(*) n from scans").get()).toEqual({ n: 0 });
  });

  it("Chromium belum terpasang → gagal dengan kode browser_missing, tanpa retry", async () => {
    const f = fetcher();
    const { BrowserMissingError } = await import("@vibeguard/collector");
    const noBrowser = { sandboxed: false, close: async () => undefined, browser: { newContext: async () => { throw new BrowserMissingError(); } } } as unknown as typeof browser;
    stopWorker = startWorker({ db, queue, browser: noBrowser, fetcher: f, rules: [secretRule] }).stop;
    const scanId = await createScan(db, queue, { url: `http://app.example:${port}/`, consent: true, validate: f.validate });
    expect(await waitStatus(scanId)).toBe("failed");
    expect(db.prepare("select error_code from scans where id = ?").get(scanId)).toEqual({ error_code: "browser_missing" });
    expect(db.prepare("select attempts from jobs").get()).toEqual({ attempts: 1 });
  });

  it("host mengarah ke alamat internal saat scan → gagal dengan kode, tanpa retry", async () => {
    const f = fetcher("10.0.0.1"); // resolve ke IP privat → ditolak di lookup
    stopWorker = startWorker({ db, queue, browser, fetcher: f, rules: [secretRule] }).stop;
    const scanId = await createScan(db, queue, { url: `http://app.example:${port}/`, consent: true, validate: f.validate });
    expect(await waitStatus(scanId)).toBe("failed");
    expect(db.prepare("select error_code from scans where id = ?").get(scanId)).toEqual({ error_code: "target_rejected" });
    expect(db.prepare("select attempts from jobs").get()).toEqual({ attempts: 1 });
  });
});
