import type { CollectedPage } from "@vibeguard/collector";
import type { SafeResponse } from "@vibeguard/net";
import type { RawFinding } from "@vibeguard/scanner";

/** Request pasif tambahan dari aturan. Di produksi = safe fetcher (GET/HEAD, anti-SSRF, rate limit). */
export type RuleFetch = (url: string, init?: { method?: "GET" | "HEAD"; headers?: Record<string, string> }) => Promise<SafeResponse>;

export interface RuleContext {
  page: CollectedPage;
  fetch: RuleFetch;
}

/** Aturan web deterministik (NFR-01): hanya pola/parser/uji HTTP, tanpa LLM. */
export interface WebRule {
  id: string;
  run(ctx: RuleContext): Promise<RawFinding[]>;
}
