export interface Clock {
  now(): number;
  sleep(ms: number): Promise<void>;
}

const realClock: Clock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};

/** Memberi jarak minimal antar request ke host yang sama (NFR-04). Aman untuk panggilan paralel. */
export class DomainRateLimiter {
  private readonly next = new Map<string, number>();
  private readonly tail = new Map<string, Promise<void>>();

  constructor(
    private readonly minIntervalMs = 1000,
    private readonly clock: Clock = realClock,
  ) {}

  acquire(host: string): Promise<void> {
    const key = host.toLowerCase();
    const prev = this.tail.get(key) ?? Promise.resolve();
    const turn = prev.then(async () => {
      const wait = (this.next.get(key) ?? 0) - this.clock.now();
      if (wait > 0) await this.clock.sleep(wait);
      this.next.set(key, this.clock.now() + this.minIntervalMs);
    });
    this.tail.set(key, turn.catch(() => undefined));
    return turn;
  }
}
