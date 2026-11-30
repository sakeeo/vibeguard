import { describe, expect, it } from "vitest";
import { DomainRateLimiter } from "./rate-limit.js";

describe("DomainRateLimiter (NFR-04: 1 req/detik per domain)", () => {
  it("request ke domain yang sama diberi jarak ≥ interval; domain lain tidak menunggu", async () => {
    let now = 0;
    const waits: number[] = [];
    const limiter = new DomainRateLimiter(1000, {
      now: () => now,
      sleep: async (ms) => {
        waits.push(ms);
        now += ms;
      },
    });
    await limiter.acquire("a.com");
    await limiter.acquire("a.com");
    await limiter.acquire("b.com");
    await limiter.acquire("A.com");
    expect(waits).toEqual([1000, 1000]);
  });

  it("panggilan paralel ke domain sama tetap berurutan", async () => {
    const limiter = new DomainRateLimiter(50);
    const start = Date.now();
    const times: number[] = [];
    await Promise.all([1, 2, 3].map(async () => {
      await limiter.acquire("x.com");
      times.push(Date.now() - start);
    }));
    times.sort((a, b) => a - b);
    expect(times[1]! - times[0]!).toBeGreaterThanOrEqual(45);
    expect(times[2]! - times[1]!).toBeGreaterThanOrEqual(45);
  });
});
