import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateScanResult } from "@vibeguard/core";
import { openDb, type Db } from "@vibeguard/db";
import { createSafeFetcher } from "@vibeguard/net";
import { createQueue, type Queue } from "@vibeguard/queue";
import { addIntegration, revokeIntegration } from "@vibeguard/supabase";
import { startTestPostgres, type TestPg } from "@vibeguard/supabase/testing";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createSupabaseScan, getScanResult } from "./scans.js";
import { startWorker } from "./worker.js";

let pg: TestPg;
let dir: string;
let db: Db;
let queue: Queue;
let stop: (() => Promise<void>) | undefined;
const secretKey = { id: "env" as const, key: randomBytes(32) };
const browser = { browser: {} as never, sandboxed: false, close: async () => {} }; // tidak dipakai untuk target supabase

beforeAll(async () => {
  pg = await startTestPostgres();
});
afterAll(() => pg?.stop());
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "vg-supa-"));
  db = openDb(join(dir, "v.db"));
  queue = createQueue(db, { pollIntervalMs: 20, retryDelayMs: 0 });
  stop = startWorker({ db, queue, browser, fetcher: createSafeFetcher(), rules: [], secretKey }).stop;
});
afterEach(async () => {
  await stop?.();
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const waitDone = async (id: string) => {
  for (let i = 0; i < 300; i++) {
    const r = db.prepare("select status from scans where id = ?").get(id) as { status: string };
    if (!["queued", "running"].includes(r.status)) return r.status;
    await new Promise((res) => setTimeout(res, 100));
  }
  throw new Error("timeout");
};

describe("scan Supabase end-to-end (worker)", () => {
  it("metadata → aturan → skor → ScanResult valid; kredensial dipakai tercatat di audit", async () => {
    const { id: integrationId } = await addIntegration(db, secretKey, pg.readerUrl);
    const scanId = await createSupabaseScan(db, queue, { integrationId });
    expect(await waitDone(scanId)).toBe("completed");
    const r = getScanResult(db, scanId);
    const v = validateScanResult(r);
    expect(v.ok ? [] : v.errors).toEqual([]);
    expect(r.target).toEqual({ type: "supabase", value: `supabase:${integrationId}` });
    expect(new Set(r.findings.map((f) => f.ruleId))).toEqual(new Set(["VG-SUPA-002", "VG-SUPA-003", "VG-SUPA-004", "VG-SUPA-006"]));
    expect(r.score?.grade).toBe("F"); // batas Kritis = D, tetapi total penalti (≈120) membuat poin 0 → F
    const actions = (db.prepare("select action from audit_log order by id").all() as { action: string }[]).map((x) => x.action);
    expect(actions).toEqual(["integration.create", "scan.create", "integration.token_used", "scan.complete"]);
    expect(JSON.stringify(db.prepare("select * from findings").all())).not.toContain("rahasia@example.com");
  });

  it("integrasi dicabut → scan gagal dengan kode jelas, tanpa retry", async () => {
    const { id: integrationId } = await addIntegration(db, secretKey, pg.readerUrl);
    const scanId = await createSupabaseScan(db, queue, { integrationId });
    await waitDone(scanId);
    revokeIntegration(db, integrationId);
    await expect(createSupabaseScan(db, queue, { integrationId })).rejects.toThrow(/dicabut/);
  });
});
