import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb } from "@vibeguard/db";
import { afterEach, describe, expect, it } from "vitest";
import { createQueue, SCAN_QUEUE, type QueueOptions } from "./index.js";

const FAST: QueueOptions = { pollIntervalMs: 20, jobTimeoutMs: 300, retryDelayMs: 0 };
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const fileDb = () => {
  const d = mkdtempSync(join(tmpdir(), "vg-q-"));
  dirs.push(d);
  return join(d, "q.db");
};
const waitFor = async (cond: () => boolean, ms = 10_000) => {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error("timeout menunggu kondisi");
    await new Promise((r) => setTimeout(r, 20));
  }
};

describe("antrian lokal: enqueue/work", () => {
  it("handler menerima payload { scanId }", async () => {
    const q = createQueue(openDb(":memory:"), FAST);
    const got: unknown[] = [];
    q.workScans(async (p) => void got.push(p));
    await q.enqueueScan({ scanId: "scn_x" });
    await waitFor(() => got.length === 1);
    await q.stop();
    expect(got).toEqual([{ scanId: "scn_x" }]);
  });

  it("menolak payload selain { scanId } (data target tidak masuk antrian)", async () => {
    const q = createQueue(openDb(":memory:"), FAST);
    await expect(q.enqueueScan({ scanId: "scn_x", url: "https://a" } as never)).rejects.toThrow(TypeError);
    await expect(q.enqueueScan({ scanId: "" })).rejects.toThrow(TypeError);
    await q.stop();
  });
});

describe("antrian lokal: retry, timeout, dead-letter, eksklusivitas", () => {
  it("gagal terus → dicoba tepat 4× lalu dead-letter 1×", async () => {
    const db = openDb(":memory:");
    const q = createQueue(db, FAST);
    let attempts = 0;
    const dead: unknown[] = [];
    q.onDeadLetter(async (p) => void dead.push(p));
    q.workScans(async () => {
      attempts += 1;
      throw new Error("gagal");
    });
    await q.enqueueScan({ scanId: "scn_dead" });
    await waitFor(() => dead.length === 1);
    await new Promise((r) => setTimeout(r, 200));
    await q.stop();
    expect(attempts).toBe(4);
    expect(dead).toEqual([{ scanId: "scn_dead" }]);
    expect(db.prepare("select status, attempts, last_error from jobs").get()).toEqual({
      status: "dead",
      attempts: 4,
      last_error: "gagal",
    });
  });

  it("handler menggantung → timeout lalu dicoba ulang, slot dilepas", async () => {
    const q = createQueue(openDb(":memory:"), FAST);
    let attempts = 0;
    q.workScans(async (_p, signal) => {
      attempts += 1;
      if (attempts === 1) await new Promise((_r, reject) => signal.addEventListener("abort", () => reject(new Error("aborted"))));
    });
    await q.enqueueScan({ scanId: "scn_hang" });
    await waitFor(() => attempts >= 2);
    await q.stop();
    expect(attempts).toBe(2);
  });

  it("job aktif yang kuncinya kedaluwarsa (proses mati) diambil ulang", async () => {
    const db = openDb(":memory:");
    db.prepare(
      `insert into jobs (id, queue, payload, status, attempts, max_attempts, locked_until)
       values ('job_1', ?, '{"scanId":"scn_crash"}', 'active', 1, 4, '2000-01-01T00:00:00.000Z')`,
    ).run(SCAN_QUEUE);
    const q = createQueue(db, FAST);
    const got: string[] = [];
    q.workScans(async (p) => void got.push(p.scanId));
    await waitFor(() => got.length === 1);
    await q.stop();
    expect(got).toEqual(["scn_crash"]);
  });

  it("dua proses pada file yang sama, 20 job → tiap scanId diproses tepat sekali", async () => {
    const file = fileDb();
    const a = createQueue(openDb(file), FAST);
    const b = createQueue(openDb(file), FAST);
    const seen: string[] = [];
    const handler = async (p: { scanId: string }) => {
      seen.push(p.scanId);
      await new Promise((r) => setTimeout(r, 10));
    };
    a.workScans(handler, { concurrency: 3 });
    b.workScans(handler, { concurrency: 3 });
    for (let i = 0; i < 20; i++) await a.enqueueScan({ scanId: `scn_${i}` });
    await waitFor(() => seen.length >= 20);
    await new Promise((r) => setTimeout(r, 300));
    await Promise.all([a.stop(), b.stop()]);
    expect(seen.length).toBe(20);
    expect(new Set(seen).size).toBe(20);
  });
});
