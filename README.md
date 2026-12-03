<div align="center">

<h1>◆ VibeGuard</h1>

<p><strong>A local-first security scanner for AI-built ("vibe-coded") apps</strong> — catching exposed Supabase tables, open Firebase rules, leaked secrets, unsigned payment webhooks, and unprotected AI endpoints across <strong>CLI</strong>, <strong>Local Dashboard</strong>, and <strong>MCP</strong>.</p>

<p>
  <a href="https://github.com/sakeeo/vibeguard/actions/workflows/ci.yml"><img src="https://github.com/sakeeo/vibeguard/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://www.npmjs.com/package/@muhammadlim/vibeguard"><img src="https://img.shields.io/npm/v/@muhammadlim/vibeguard?label=npm&color=cb3837" alt="npm"></a>
  <a href=".nvmrc"><img src="https://img.shields.io/badge/node-%E2%89%A522.12%20LTS-339933" alt="Node.js 22 LTS"></a>
  <a href="tsconfig.base.json"><img src="https://img.shields.io/badge/TypeScript-strict-3178C6" alt="TypeScript strict"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-blue" alt="License: Apache-2.0"></a>
</p>

<p>
  <a href="https://sakeeo.github.io/vibeguard/">Project Page</a> ·
  <a href="https://www.npmjs.com/package/@muhammadlim/vibeguard">npm</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#detection-coverage">Detection Coverage</a> ·
  <a href="#security-design">Security Design</a> ·
  <a href="#engineering-documentation">Docs</a>
</p>

<img src="docs/assets/demo.gif" alt="VibeGuard local dashboard demo showing passive URL scan, A-F security grade, and copyable SQL/code/AI-prompt fixes" width="820">

<p><em>Recorded from the local Next.js dashboard on <code>127.0.0.1:4317</code>: passive URL scan, A–F report, and copy-ready SQL, code, and AI-builder fix prompts.</em></p>

</div>

> [!NOTE]
> **Release status (`v0.2.0`):** Published on npm as [`@muhammadlim/vibeguard`](https://www.npmjs.com/package/@muhammadlim/vibeguard) via npm Trusted Publishing (OIDC) with provenance. The ~6 MB tarball bundles the CLI, standalone Next.js dashboard (`npx @muhammadlim/vibeguard ui`), SARIF 2.1.0 exporter, and read-only MCP server with 23 deterministic rules. Report output text is currently in **Bahasa Indonesia**.

---

## Highlights at a Glance

| Highlight | Details |
| :--- | :--- |
| **Zero-cloud, local-first** | Runs entirely on `127.0.0.1` — no accounts, no cloud backend, no code uploads, and 90-day local SQLite retention in `~/.vibeguard/`. |
| **3 Surfaces, 1 Core** | CLI (`npx @muhammadlim/vibeguard`), bundled Next.js 16 local dashboard (`vibeguard ui`), and read-only MCP stdio server (`vibeguard mcp`) for Cursor and Claude. |
| **23 Deterministic Rules** | Mapped to **OWASP Top 10:2025**, **OWASP LLM Top 10:2025**, and **CWE**, scored **A–F** with **CISA KEV** and **FIRST EPSS** prioritization. |
| **Threat-Modeled Security** | 33-threat security model with automated test evidence — IP-pinned anti-SSRF fetcher (wrapping all Playwright requests), AES-256-GCM credentials in native OS Keychain, Host/Origin/token localhost guard, and prompt-injection-resistant MCP output. |
| **Verified & Self-Tested** | 340+ automated tests across 39 test suites, a 43-case test corpus (37 synthetic fixtures + 6 local S1 lab fixtures via `corpus record`), 3-OS CI keychain matrix (Linux, macOS, Windows), CycloneDX SBOM, and self-dogfooding SARIF upload to GitHub Code Scanning. |

---

## Why VibeGuard Exists

AI app builders such as Lovable, Bolt, v0, Cursor, and Claude Code make it fast to ship an app in an afternoon—often on top of Supabase or Firebase and deployed to Vercel or Netlify. They also tend to repeat the same high-impact misconfigurations:

- a Supabase table readable by any visitor because Row Level Security (RLS) is disabled;
- a Firebase Realtime Database, Firestore collection, or Storage bucket left in open "test mode";
- a Supabase `service_role` key, payment secret, or LLM provider key shipped inside frontend JavaScript;
- a payment webhook (Midtrans, Xendit, DOKU) or AI route handler that accepts unauthenticated or unsigned requests.

Generic scanners rarely catch stack-specific mistakes like PostgREST exposure, client-trusted payment redirects, or Indonesian gateway signature checks. VibeGuard targets those failure modes directly and pairs every deterministic finding with:

- a plain-language explanation of the risk;
- an **A–F grade** backed by a published scoring formula ([`docs/SCORING_SPEC.md`](docs/SCORING_SPEC.md));
- a ready-to-paste fix: SQL migration, server code snippet, or a prompt you can feed straight back into your AI builder.

---

## Architecture

```mermaid
flowchart LR
  B["Browser (127.0.0.1 + token, Host and Origin guard)"] --> WEB["Next.js Dashboard (apps/web)"]
  T["Terminal"] --> CLI["CLI (packages/cli)"]
  A["AI Agent (Cursor / Claude)"] -->|stdio| MCP["MCP Server (read-only)"]

  WEB --> ENG["Scan Engine & Deterministic Rule Engine (23 rules · OWASP/CWE · A-F Scorer)"]
  CLI --> ENG
  MCP --> ENG

  ENG --> PW["Playwright Collector"]
  PW --> NET["Anti-SSRF Safe Fetcher (GET/HEAD · IP-pinned · 1 req/s)"]
  NET --> TARGET["Target Web App"]

  ENG --> REPO["Local Repo & Lockfile Scanner"]
  REPO -. "package names & versions only" .-> OSV["OSV API (optional)"]

  ENG --> SUPA["Read-Only Supabase Catalog Inspector"]
  SUPA --> PG["User Supabase Postgres (catalog only)"]

  ENG --> DB["SQLite + Append-Only Audit Log (~/.vibeguard/)"]
  ENG --> KC["OS Keychain (AES-256-GCM)"]
  ENG -. "optional · redacted rule text only" .-> LLM["BYOK LLM Explainer"]
```

Key architectural trade-offs documented in the ADRs:

- **Local-first single-user pivot** ([ADR-0012](docs/adr/0012-local-first-single-user.md)–[ADR-0018](docs/adr/0018-kunci-di-keychain-os.md)): Replaced a multi-tenant hosted SaaS design with an embedded SQLite store and a bundled standalone Next.js dashboard inside a ~6 MB npm package.
- **Deterministic detection, optional LLM explanation** ([ADR-0006](docs/adr/0006-llm-hanya-penjelas.md), [ADR-0016](docs/adr/0016-llm-opsional-byok.md)): Rules alone decide findings and A–F scores. An optional BYOK OpenAI-compatible endpoint (OpenAI, DeepSeek, or local Ollama) only enriches explanations from generic rule metadata and never sees secrets or target payloads.
- **One schema, every output**: A single normalized finding and scan-result schema drives pretty terminal output, JSON, SARIF 2.1.0, dashboard HTML exports, and MCP tool responses.

---

## Quick Start

Requires **Node.js 22 LTS** (see [`.nvmrc`](.nvmrc)).

```bash
npx @muhammadlim/vibeguard scan .                                            # scan current repo
npx @muhammadlim/vibeguard install-browser                                   # once, for URL scans
npx @muhammadlim/vibeguard scan-url https://your-app.vercel.app --i-own-this # passive URL scan
npx @muhammadlim/vibeguard ui                                                # local dashboard (127.0.0.1:4317)
npx @muhammadlim/vibeguard doctor                                            # verify keychain, Chromium, permissions
```

`vibeguard ui` prints a localhost link such as `http://127.0.0.1:4317/?token=…`. No live target ready yet? Open **Demo report** (`/demo`) in the dashboard to evaluate a full A–F report generated from the built-in corpus without credentials or network access.

### GitHub Code Scanning (SARIF)

```bash
npx @muhammadlim/vibeguard scan . --format sarif --output vibeguard
```

Upload `vibeguard.sarif` with `github/codeql-action/upload-sarif`.

### MCP Server (Cursor, Claude Desktop, …)

```json
{
  "mcpServers": {
    "vibeguard": {
      "command": "npx",
      "args": ["-y", "@muhammadlim/vibeguard", "mcp"]
    }
  }
}
```

Exposes three read-only tools (`readOnlyHint`): `scan_path`, `scan_url` (requires `i_own_this: true`), and `list_rules`.

<details>
<summary>CLI Reference: all commands, flags &amp; exit codes</summary>

#### Commands

| Command | Purpose |
| :--- | :--- |
| `vibeguard scan [folder]` | Scan a project folder locally (default `.`) |
| `vibeguard scan-url <url> --i-own-this` | Passive scan of a public URL you own |
| `vibeguard ui [--port N]` | Start the local dashboard on `127.0.0.1` |
| `vibeguard install-browser` | Download Chromium for URL scans (add `--with-deps` on Linux if system libraries are missing) |
| `vibeguard doctor` | Inspect key storage source, OS keychain availability, Chromium, version, and data-folder permissions |
| `vibeguard corpus record <url>` / `corpus validate [dir]` | Record and validate anonymised test fixtures ([ADR-0019](docs/adr/0019-korpus-kasus-nyata.md)) |
| `vibeguard mcp` | Run the MCP server over stdio |
| `vibeguard rules list` | Print all 23 rules |

#### Scan Options

| Option | Meaning |
| :--- | :--- |
| `--format pretty\|json\|sarif` | Repeatable; combining multiple formats requires `--output` |
| `--output <file>` | Write output to disk (`.json` / `.sarif` / `.txt` suffixes added for multi-format runs) |
| `--fail-on critical\|high\|medium\|low\|none` | Severity threshold that triggers exit code `1` (default `high`) |
| `--offline` | Disable network requests (skips the OSV dependency lookup) |

#### Exit Codes

| Code | Meaning |
| :--- | :--- |
| `0` | Clean (no findings at or above `--fail-on`) |
| `1` | Findings at or above threshold |
| `2` | Partial scan |
| `3` | Usage error |
| `4` | Internal error |

To suppress a reviewed false positive across scans, add its fingerprint to `.vibeguardignore`.

</details>

---

## Detection Coverage

VibeGuard includes **23 deterministic rules** spanning three scan modes. Every rule, severity rule, and test case is specified in [`docs/RULE_CATALOG.md`](docs/RULE_CATALOG.md) (or via `vibeguard rules list`), and scored with [`docs/SCORING_SPEC.md`](docs/SCORING_SPEC.md).

### 1. Passive URL Scan (framework-agnostic)

`vibeguard scan-url <url> --i-own-this` (or via the dashboard).

Inspects what the browser receives over public HTTPS, working across any frontend stack:

- **Frameworks & builders:** Next.js, React (Vite, CRA), Vue/Nuxt, Svelte/SvelteKit, Astro, Angular, Remix, plain HTML/JS, and apps built with Lovable, Bolt, or v0.
- **Hosting:** Vercel, Netlify, Cloudflare Pages, Firebase Hosting, GitHub Pages, or self-hosted VPS.

| Area | Rules | What is checked |
| :--- | :--- | :--- |
| **Supabase** | `VG-SUPA-001`, `VG-SUPA-005` | Locates the project URL and anon/publishable key in the bundle. Probes referenced `.from("table")` targets (up to 25) for **row count only** via `HEAD … Prefer: count=exact`. Also flags `service_role` / `sb_secret_` keys shipped to the browser. |
| **Firebase** | `VG-FB-001`, `VG-FB-002` | Reads `firebaseConfig` and checks whether Realtime Database, referenced Firestore collections (`collection(db, "x")`, `.collection("x")`, up to 15), or Storage buckets allow anonymous read or listing. |
| **Secrets in the bundle** | `VG-SEC-001`, `VG-AI-002` | Detects Stripe `sk_live_`/`rk_live_`, Midtrans server keys, Xendit secret keys, AWS access keys, GitHub tokens, Resend, OpenAI, Anthropic, and PEM private keys. Public client keys (Supabase anon, Firebase `apiKey`, Stripe `pk_`, Midtrans client key) are allow-listed. |
| **Exposed files** | `VG-SEC-003` | Checks for publicly downloadable `/.env` or `/.git/config`. |
| **Headers & cookies** | `VG-HDR-001`, `VG-HDR-002`, `VG-HDR-004` | Detects missing CSP/HSTS/X-Frame-Options/`nosniff`, permissive CORS reflecting arbitrary origins with credentials, and session cookies missing `Secure`/`HttpOnly`. |
| **Code exposure** | `VG-HDR-003`, `VG-ERR-001`, `VG-AI-003` | Detects exposed production source maps, server stack traces in error responses, and LLM system prompts embedded in frontend bundles. |
| **Vulnerable JS libraries** | `VG-DEP-001` | Matches loaded frontend library versions against the retire.js vulnerability database. |

**Passive by design:** Uses `GET`/`HEAD` requests only (including `HEAD … Prefer: count=exact` for Supabase), capped at 1 request/second per domain, routed through the anti-SSRF filter. Leaked secrets are never validated against external providers, and target row/document data is never stored—only booleans and counts.

**Limits:** Does not log in or crawl behind authentication; Supabase tables and Firestore collections are discovered from references present in frontend code.

### 2. Local Repository Scan

`vibeguard scan .` (or `npx @muhammadlim/vibeguard scan .`).

Scans project files locally while respecting `.gitignore` and skipping `node_modules`, `dist`, `.next`, `build`, and similar output folders. Secret detection applies across all text languages (JS/TS, Python, Go, PHP, Ruby, Java/Kotlin, Swift, YAML/TOML/JSON, `.env*`, `Dockerfile`); code and dependency rules target the **JavaScript/TypeScript** ecosystem.

| Area | Rules | Supported stacks & behavior |
| :--- | :--- | :--- |
| **Secrets in the repo** | `VG-SEC-002` | Any text language. `.env.example`, `.sample`, `.template`, and obvious placeholders are ignored. |
| **`service_role` in client code** | `VG-SUPA-005` | Client contexts detected via `"use client"`, Next.js `app/**/page.tsx`, non-API `pages/`, `components/`, `hooks/`, `public/`, and `.vue`/`.svelte`/`.html` files. |
| **Unsigned payment webhooks** | `VG-PAY-001` | **Midtrans** (`signature_key` SHA-512 or official SDK), **Xendit** (`x-callback-token` matched against env), and **DOKU** (HMAC-SHA256 `Signature`) in server handlers writing to Supabase, Prisma, or raw SQL `UPDATE`. |
| **Client-trusted payment status** | `VG-PAY-002` | Client pages reading `?status=success` (`paid`, `settlement`, `lunas`, …) from URL query parameters and mutating state. |
| **Unprotected AI endpoints** | `VG-AI-001` | Server handlers calling OpenAI SDK, `@anthropic-ai/sdk`, Vercel AI SDK (`streamText`, `generateText`, …), DeepSeek, or Gemini without auth checks or rate limiting (marked tentative when a `middleware` file exists). |
| **AI keys in code** | `VG-AI-002` | OpenAI and Anthropic keys detected in any file. |
| **Vulnerable dependencies** | `VG-DEP-002` | **npm ecosystem:** `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`. Queries OSV with package names and versions only (skip with `--offline`), enriched with CISA KEV and FIRST EPSS. |

**Recognized server handler paths:** Next.js App Router `route.ts`, Next.js `pages/api/`, generic `api/` and `server/` directories, `server.ts`, Netlify/Firebase `functions/`, and Supabase Edge Functions (`supabase/functions/`).

**Not covered yet:** Lockfile dependency audits for Python, Go, PHP, Ruby, or Java, and webhook/AI-endpoint rules for non-JS backends (Django, Laravel, Rails, Spring, Go)—though secret detection still scans those languages.

### 3. Read-Only Supabase Catalog Check (optional)

In the dashboard under **Settings → Supabase**, supply a Postgres connection string for a read-only role (the least-privilege SQL script is provided in the UI). VibeGuard opens a read-only session to inspect Postgres catalog views only—table contents are never queried:

| Rule | Check |
| :--- | :--- |
| `VG-SUPA-002` | RLS disabled on an API-exposed table |
| `VG-SUPA-003` | Overly permissive RLS policy (e.g., `using (true)`) |
| `VG-SUPA-004` | Excessive grants assigned to `anon` or `authenticated` |
| `VG-SUPA-006` | Publicly accessible Storage buckets |

---

## Security Design

VibeGuard is engineered against a documented 33-threat model ([`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md)) with automated tests mapped in [`docs/security/THREAT_CHECKLIST.md`](docs/security/THREAT_CHECKLIST.md):

- **Anti-SSRF & Passive Network Boundary (`@vibeguard/net`):** Performs DNS resolution with IP pinning, re-validating every redirect hop and blocking private, loopback, link-local, cloud metadata, IPv6-mapped, NAT64, and 6to4 addresses. *Every* Playwright Chromium request routes through this safe fetcher; requests are restricted to `GET`/`HEAD`, ≤1 req/s per domain, and bounded timeouts, body sizes, and script counts.
- **Localhost Defense-in-Depth:** Dashboard binds to `127.0.0.1` by default, protected by a per-launch local token (`HttpOnly; SameSite=Strict` cookie), `Host` header allowlist (DNS rebinding protection), and `Origin` verification (CSRF protection). Local data in `~/.vibeguard/` (overridable via `VIBEGUARD_DATA_DIR`) uses `0700` directory permissions, `0600` SQLite/WAL/SHM permissions (`umask 077`), 90-day automatic purge, and an append-only `audit_log` table.
- **OS Keychain Encryption:** Supabase connection strings are encrypted with AES-256-GCM. From v0.2 onward, the encryption key lives in the native OS keychain (macOS Keychain, Windows Credential Manager, Linux Secret Service via `@napi-rs/keyring`, tested across all three OSes in CI) with verified automatic migration from legacy key files and an explicit warning when falling back to file storage.
- **Chromium Sandbox:** Launches Chromium with sandboxing enabled where supported. On Linux hosts that restrict unprivileged user namespaces (such as Ubuntu 24.04+ with AppArmor), VibeGuard falls back cleanly and displays a warning in **Settings** while still routing all browser traffic through the anti-SSRF `GET`/`HEAD` fetcher. Set `VIBEGUARD_CHROMIUM_SANDBOX=1` to require the sandbox, or run inside the Docker container for extra isolation.
- **Prompt-Injection-Resistant MCP:** Exposes read-only tools only (`readOnlyHint`), wraps output as untrusted data, and sanitizes/truncates target-derived strings.
- **Supply-Chain & Release Integrity:** Releases publish from GitHub Actions using **npm Trusted Publishing (OIDC)** with provenance (no long-lived npm token). CI enforces full-history Gitleaks secret scanning, OSV dependency scanning, a license policy gate (rejecting AGPL, ELv2, and SSPL), CycloneDX SBOM generation, npm tarball smoke testing, and VibeGuard self-dogfooding.

To report a vulnerability in VibeGuard itself, please follow [`SECURITY.md`](SECURITY.md).

---

## Responsible Use

> [!IMPORTANT]
> Scan **only applications you own or have explicit written permission to test.** Unauthorized security scanning can be illegal; in Indonesia, this includes provisions under the **UU ITE** law. Passive URL scanning enforces explicit consent via `--i-own-this` (CLI), `i_own_this: true` (MCP), and an ownership confirmation checkbox in the dashboard.

---

## Tech Stack & Repository Layout

### Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Runtime & Language** | Node.js 22 LTS, TypeScript (strict), pnpm 11 workspaces |
| **Web Dashboard** | Next.js 16 (standalone bundle), React 19, Geist |
| **Collector & Network** | Playwright Core (headless Chromium), Undici (anti-SSRF safe fetcher) |
| **Storage & Security** | SQLite (`better-sqlite3`), `postgres` (read-only catalog), `@napi-rs/keyring`, AES-256-GCM |
| **AI & Integrations** | `@modelcontextprotocol/sdk` (stdio), SARIF 2.1.0, optional OpenAI-compatible BYOK LLM |
| **Testing & Supply Chain** | Vitest (39 test suites, 340+ tests), ESLint 10, Gitleaks, OSV-Scanner, Syft (CycloneDX SBOM), GitHub Actions (OIDC) |

### Monorepo Layout

| Path | Contents |
| :--- | :--- |
| [`apps/web`](apps/web) | Local Next.js 16 dashboard, localhost Host/Origin/token guard, API routes, and demo report |
| [`apps/worker`](apps/worker) | Scan execution pipeline, job runner, and optional BYOK explanation enrichment |
| [`packages/cli`](packages/cli) | Published `@muhammadlim/vibeguard` npm package: CLI, MCP stdio server, `doctor`, and bundled dashboard |
| [`packages/collector`](packages/collector) | Headless Chromium page collector wired through the anti-SSRF safe fetcher |
| [`packages/core`](packages/core) | Unified finding schema, secret redaction (`maskSecret`), fingerprints, SARIF builder, and A–F scorer |
| [`packages/db`](packages/db) | Local SQLite schema, migrations, 90-day retention purge, and append-only `audit_log` |
| [`packages/net`](packages/net) | IP-pinned anti-SSRF policy, redirect validator, safe fetcher, and per-domain rate limiter |
| [`packages/queue`](packages/queue) | Local SQLite-backed job queue |
| [`packages/rules`](packages/rules) | 23 deterministic rules, OWASP/CWE metadata, retire.js loader, and corpus test runner |
| [`packages/scanner`](packages/scanner) | Process isolation, finding normalizer, and tool adapter orchestration |
| [`packages/supabase`](packages/supabase) | Read-only Postgres catalog checks, AES-256-GCM encryption, and OS keychain integration |
| [`corpus/`](corpus) | 43 test fixtures: 37 synthetic fixtures + 6 anonymised local S1 lab fixtures awaiting manual label review ([ADR-0019](docs/adr/0019-korpus-kasus-nyata.md)) |
| [`labs/s1/`](labs/s1) | 6 local deliberately vulnerable S1 sample apps recorded into `corpus/s1-*` |
| [`site/`](site) | Static project landing page published to GitHub Pages |
| [`docs/`](docs) | PRD, Software Architecture Document, 19 ADRs, Rule Catalog, Scoring Spec, Threat Model, and OpenAPI contract |

---

## Engineering Documentation

| Document | Focus |
| :--- | :--- |
| [`docs/SAD.md`](docs/SAD.md) | Software Architecture Document & v2 local-first transition |
| [`docs/adr/`](docs/adr) | 19 Architecture Decision Records covering storage, security, bundling, and corpus ethics |
| [`docs/RULE_CATALOG.md`](docs/RULE_CATALOG.md) | Full specification, detection logic, and test cases for all 23 rules |
| [`docs/SCORING_SPEC.md`](docs/SCORING_SPEC.md) | Deterministic A–F scoring formula, KEV/EPSS severity escalation, and tie-breaking rules |
| [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md) | 33-threat analysis across local UI, SSRF, MCP, credentials, and supply chain |
| [`docs/security/THREAT_CHECKLIST.md`](docs/security/THREAT_CHECKLIST.md) | Verification checklist mapping each threat ID to test files and CI evidence |
| [`docs/INTERFACE_CONTRACT.md`](docs/INTERFACE_CONTRACT.md) | Core `Finding` and `ScanResult` schemas shared across CLI, UI, SARIF, and MCP |
| [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) | SQLite tables, retention rules, and audit logging design |
| [`docs/openapi.yaml`](docs/openapi.yaml) | Local dashboard API specification |

---

## Optional Configuration, Docker & Local Development

<details>
<summary>Optional: AI Explanations (BYOK)</summary>

Set `LLM_BASE_URL`, `LLM_API_KEY`, and `LLM_MODEL` to any OpenAI-compatible endpoint (OpenAI, DeepSeek, or a local Ollama instance). Without them, VibeGuard falls back to built-in deterministic explanations. Only generic/redacted finding metadata is ever sent—secrets, target URLs, and target data are never included.

</details>

<details>
<summary>Optional: Docker (non-root, read-only filesystem)</summary>

```bash
docker build -t vibeguard .
docker run --rm -p 127.0.0.1:4317:4317 -v vibeguard-data:/data --read-only --tmpfs /tmp vibeguard
```

Open the localhost token URL printed in `docker logs <container>`.

- Runs as a non-root user with a read-only root filesystem.
- Bind the port **only** to `127.0.0.1` and keep it at **`4317:4317`** (the Host header guard enforces port `4317`).
- Image size is ~1.3 GB (primarily Chromium and its system libraries).
- If `docker build` stalls at `apt-get update`, pass `--network host`.

</details>

<details>
<summary>Local Development &amp; Releasing</summary>

#### Prerequisites

Node.js **22 LTS** (see [`.nvmrc`](.nvmrc)) and **pnpm 11**. Docker is not required for local development.

```bash
pnpm install                                                                        # also installs the gitleaks pre-commit hook
pnpm --filter @vibeguard/collector exec playwright-core install chromium-headless-shell  # once, for URL scans
cp .env.example .env                                                                # optional; all variables have defaults
pnpm test
pnpm dev                                                                            # or: pnpm build && pnpm start
```

| Command | Purpose |
| :--- | :--- |
| `pnpm test` / `pnpm typecheck` / `pnpm lint` | Run unit/integration tests, TypeScript checks, and ESLint |
| `pnpm ci:local` | Run full CI checks locally: Gitleaks, OSV-Scanner, license policy gate, and CycloneDX SBOM |

#### Repository Safeguards

- A Gitleaks pre-commit hook blocks commits containing secrets.
- CI fails on AGPL, ELv2, SSPL, or unclear dependency licenses.
- CI runs VibeGuard against its own repository and uploads SARIF to GitHub Code Scanning.

#### Releasing

1. Bump the version in [`packages/cli/package.json`](packages/cli/package.json) and [`CHANGELOG.md`](CHANGELOG.md).
2. Run `git tag vX.Y.Z && git push origin vX.Y.Z`.

The release workflow validates the build, publishes to npm with OIDC provenance, and creates the GitHub Release.

</details>

---

## Contributing & License

Contributions are welcome—please read [`CONTRIBUTING.md`](CONTRIBUTING.md) (DCO sign-off, passive-mode rules, and test corpus guidelines) and [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md). Release history is tracked in [`CHANGELOG.md`](CHANGELOG.md).

Licensed under the [Apache License 2.0](LICENSE). Third-party components and vulnerability datasets are documented in [`THIRD_PARTY.md`](THIRD_PARTY.md) and [`NOTICE`](NOTICE).
