import { corsRule, cookieFlagsRule, securityHeadersRule, sensitiveFilesRule, sourceMapRule, stackTraceRule, systemPromptRule } from "./rules/config.js";
import { createDependencyRule, type RetireRepository } from "./rules/dependencies.js";
import { firebaseRule } from "./rules/firebase.js";
import { secretsRule, supabaseServiceRoleRule } from "./rules/secrets.js";
import { supabaseOpenTableRule } from "./rules/supabase.js";
import type { WebRule } from "./types.js";

export type { RuleContext, RuleFetch, WebRule } from "./types.js";
export { RULE_META } from "./meta.js";
export {
  compareVersions,
  createDependencyRule,
  detectLibraries,
  loadRetireRepository,
  RETIRE_REPOSITORY_URL,
  vulnerabilitiesFor,
  type RetireRepository,
} from "./rules/dependencies.js";

/** Semua aturan web pasif (RULE_CATALOG kanal W). Aturan library butuh repositori retire.js. */
export function webRules(opts: { retire?: RetireRepository; enricher?: import("./enrich.js").VulnEnricher } = {}): WebRule[] {
  return [
    supabaseOpenTableRule,
    supabaseServiceRoleRule,
    firebaseRule,
    secretsRule,
    sensitiveFilesRule,
    securityHeadersRule,
    corsRule,
    sourceMapRule,
    cookieFlagsRule,
    stackTraceRule,
    systemPromptRule,
    ...(opts.retire ? [createDependencyRule(opts.retire, opts.enricher)] : []),
  ];
}
export { fixtureFetch, fixturePage, loadFixtures, materialize, metrics, runFixture, type Fixture, type FixtureResult, type RuleMetrics } from "./corpus.js";
export { finding } from "./meta.js";
export { looksReal, SECRET_PATTERNS, type SecretPattern } from "./rules/secrets.js";
export { decodeJwtPayload, JWT_RE, PII_NAME } from "./util.js";
export { createVulnEnricher, EPSS_URL, KEV_URL, prioritize, type VulnEnricher } from "./enrich.js";
