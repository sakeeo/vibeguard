import { describe, expect, it } from "vitest";
import { urlFor, withTestDb } from "../../../db/test/db.js";
import { createQueue } from "./index.js";

const waitFor = async (cond: () => boolean, ms = 60_000) => {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error("timeout menunggu kondisi");
    await new Promise((r) => setTimeout(r, 200));
  }
};

describe("queue: retry, timeout, DLQ, eksklusivitas", () => {
  it("gagal terus → dicoba tepat 4× lalu masuk dead-letter 1×", async () => {
    await withTestDb(
      async ({ name }) => {
        const q = await createQueue(urlFor(name), { testMode: true });
        let attempts = 0;
        const dead: unknown[] = [];
        try {
          await q.onDeadLetter(async (p) => {
            dead.push(p);
          });
          await q.workScans(async () => {
            attempts += 1;
            throw new Error("gagal");
          });
          await q.enqueueScan({ scanId: "scn_dead" });
          await waitFor(() => dead.length === 1);
          await new Promise((r) => setTimeout(r, 1_500));
          expect(attempts).toBe(4);
          expect(dead).toEqual([{ scanId: "scn_dead" }]);
        } finally {
          await q.stop();
        }
      },
      { migrate: false },
    );
  });

  it("handler menggantung → job kedaluwarsa lalu dicoba ulang", async () => {
    await withTestDb(
      async ({ name }) => {
        const q = await createQueue(urlFor(name), { testMode: true });
        let attempts = 0;
        try {
          await q.workScans(async () => {
            attempts += 1;
            if (attempts === 1) await new Promise(() => {}); // tidak pernah selesai
          }, { concurrency: 2 }); // slot kedua mewakili worker lain yang mengambil alih
          await q.enqueueScan({ scanId: "scn_hang" });
          await waitFor(() => attempts >= 2);
          expect(attempts).toBeGreaterThanOrEqual(2);
        } finally {
          await q.stop({ graceful: false });
        }
      },
      { migrate: false },
    );
  });

  it("dua worker, 20 job → tiap scanId diproses tepat sekali", async () => {
    await withTestDb(
      async ({ name }) => {
        const url = urlFor(name);
        const a = await createQueue(url, { testMode: true });
        const b = await createQueue(url, { testMode: true });
        const seen: string[] = [];
        const handler = async (p: { scanId: string }) => {
          seen.push(p.scanId);
          await new Promise((r) => setTimeout(r, 20));
        };
        try {
          await a.workScans(handler, { concurrency: 3 });
          await b.workScans(handler, { concurrency: 3 });
          for (let i = 0; i < 20; i++) await a.enqueueScan({ scanId: `scn_${i}` });
          await waitFor(() => seen.length >= 20);
          await new Promise((r) => setTimeout(r, 1_000));
          expect(seen.length).toBe(20);
          expect(new Set(seen).size).toBe(20);
        } finally {
          await a.stop();
          await b.stop();
        }
      },
      { migrate: false },
    );
  });
});
