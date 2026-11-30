import { Agent, fetch as undiciFetch } from "undici";

/**
 * Opsi koneksi "Happy Eyeballs": coba IPv6 & IPv4 bergantian dengan cepat. Tanpa ini, jaringan dengan
 * IPv6 rusak membuat permintaan menggantung sampai connect timeout (ditemukan saat dogfooding OSV).
 */
export const HAPPY_EYEBALLS = { autoSelectFamily: true, autoSelectFamilyAttemptTimeout: 500, timeout: 15_000 } as const;

let shared: Agent | undefined;

/** fetch untuk layanan tepercaya yang dipilih VibeGuard sendiri (OSV, retire.js, LLM) — bukan untuk target scan. */
export const networkFetch: typeof fetch = ((input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
  shared ??= new Agent({ connect: HAPPY_EYEBALLS });
  return undiciFetch(input as never, { ...(init as object), dispatcher: shared } as never) as unknown as Promise<Response>;
}) as typeof fetch;
