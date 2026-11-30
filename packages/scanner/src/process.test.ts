import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { runProcess } from "./process.js";

const node = process.execPath;

/** Mati = tidak ada lagi, atau zombie (sudah dibunuh, menunggu di-reap init). Polling sampai batas waktu. */
async function waitDead(pid: number, ms = 5_000): Promise<boolean> {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    try {
      process.kill(pid, 0);
    } catch {
      return true;
    }
    try {
      if (/\) Z /.test(readFileSync(`/proc/${pid}/stat`, "utf8"))) return true;
    } catch {
      return true;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
}

describe("runProcess", () => {
  it("menangkap stdout, stderr, kode keluar", async () => {
    const r = await runProcess(node, ["-e", "process.stdout.write('hai'); process.stderr.write('err'); process.exit(3)"]);
    expect(r).toMatchObject({ exitCode: 3, stdout: "hai", stderr: "err", timedOut: false, truncated: false });
    expect(r.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("timeout mematikan seluruh grup proses (termasuk cucu)", { timeout: 20_000 }, async () => {
    const script = `
      const { spawn } = require('node:child_process');
      const c = spawn(process.execPath, ['-e', 'setInterval(()=>{}, 1000)'], { stdio: 'ignore' });
      process.stdout.write(String(c.pid));
      setInterval(() => {}, 1000);`;
    // Timeout cukup panjang supaya anak sempat menyala dan menulis PID cucu walau mesin sibuk
    // (dengan 500 ms, Node di bawah beban belum sempat start → stdout kosong → PID 0).
    const r = await runProcess(node, ["-e", script], { timeoutMs: 4_000 });
    expect(r.timedOut).toBe(true);
    const grandchild = Number(r.stdout);
    expect(grandchild).toBeGreaterThan(0);
    expect(await waitDead(grandchild)).toBe(true);
  });

  it("output melebihi batas dipotong", async () => {
    const r = await runProcess(node, ["-e", "process.stdout.write('x'.repeat(100000))"], { maxOutputBytes: 1000 });
    expect(r.stdout.length).toBe(1000);
    expect(r.truncated).toBe(true);
  });

  it("env minimal: variabel rahasia dari proses induk tidak diwariskan", async () => {
    process.env["LLM_API_KEY"] = "rahasia-jangan-bocor";
    try {
      const r = await runProcess(node, ["-e", "process.stdout.write(String(process.env.LLM_API_KEY))"]);
      expect(r.stdout).toBe("undefined");
      const r2 = await runProcess(node, ["-e", "process.stdout.write(process.env.X ?? '')"], { env: { X: "boleh" } });
      expect(r2.stdout).toBe("boleh");
    } finally {
      delete process.env["LLM_API_KEY"];
    }
  });

  it("binary tidak ada → error ENOENT yang jelas", async () => {
    await expect(runProcess("vibeguard-tidak-ada-xyz", [])).rejects.toThrow(/ENOENT|tidak ditemukan/);
  });

  it("AbortSignal menghentikan proses", async () => {
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 200);
    const r = await runProcess(node, ["-e", "setInterval(()=>{},1000)"], { signal: ac.signal, timeoutMs: 10_000 });
    expect(r.timedOut).toBe(true);
  });
});
