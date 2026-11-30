import { describe, expect, it } from "vitest";
import { urlFor, withTestDb } from "../../../db/test/db.js";
import { createQueue } from "./index.js";

const waitFor = async (cond: () => boolean, ms = 20_000) => {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error("timeout menunggu kondisi");
    await new Promise((r) => setTimeout(r, 100));
  }
};

describe("queue: enqueue/work", () => {
  it("handler menerima payload { scanId }", async () => {
    await withTestDb(
      async ({ name }) => {
        const q = await createQueue(urlFor(name), { testMode: true });
        const got: unknown[] = [];
        try {
          await q.workScans(async (p) => {
            got.push(p);
          });
          await q.enqueueScan({ scanId: "scn_x" });
          await waitFor(() => got.length === 1);
          expect(got).toEqual([{ scanId: "scn_x" }]);
        } finally {
          await q.stop();
        }
      },
      { migrate: false },
    );
  });

  it("menolak payload berisi field lain (data target tidak boleh masuk antrian)", async () => {
    await withTestDb(
      async ({ name }) => {
        const q = await createQueue(urlFor(name), { testMode: true });
        try {
          await expect(q.enqueueScan({ scanId: "scn_x", url: "https://a" } as never)).rejects.toThrow(TypeError);
          await expect(q.enqueueScan({ scanId: "" })).rejects.toThrow(TypeError);
        } finally {
          await q.stop();
        }
      },
      { migrate: false },
    );
  });

  it("Postgres tidak terjangkau → gagal dengan pesan jelas dalam batas waktu", async () => {
    const start = Date.now();
    await expect(
      createQueue("postgres://x:y@127.0.0.1:1/none", { connectTimeoutMs: 2_000 }),
    ).rejects.toThrow(/Postgres tidak bisa dijangkau/);
    expect(Date.now() - start).toBeLessThan(10_000);
  });
});
