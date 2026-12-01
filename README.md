# VibeGuard

[![CI](https://github.com/sakeeo/vibeguard/actions/workflows/ci.yml/badge.svg)](https://github.com/sakeeo/vibeguard/actions/workflows/ci.yml) [![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE) [![npm](https://img.shields.io/npm/v/@muhammadlim/vibeguard.svg)](https://www.npmjs.com/package/@muhammadlim/vibeguard) · [Project page](https://sakeeo.github.io/vibeguard/)

**A local security scanner for AI-built ("vibe-coded") apps**: apps made with Lovable, Bolt, v0, Cursor, Claude Code and similar tools, usually on top of Supabase or Firebase and deployed to Vercel or Netlify.

VibeGuard runs entirely on your own machine as a CLI, a local web dashboard, and an MCP server for AI agents. There is no sign-up, no account, no cloud backend and no paid tier. Your code is never uploaded.

![Demo: scan a URL, read the report, copy the fix](docs/assets/demo.gif)

> **Status:** v0.1.3 is on npm as [`@muhammadlim/vibeguard`](https://www.npmjs.com/package/@muhammadlim/vibeguard), published with npm provenance. It includes the CLI, SARIF output and the MCP server, with 23 rules. Running the dashboard straight from npm (`npx @muhammadlim/vibeguard ui`) ships in v0.2, which is not released yet. Until then, run the dashboard from a clone of this repo. Report text is currently in **Bahasa Indonesia**.

---

## Why it exists

AI app builders make it easy to ship a working app in an afternoon. They also tend to repeat the same handful of mistakes:

- a Supabase table that anyone can read because Row Level Security (RLS) is off;
- a Firebase database left in "test mode";
- a `service_role` key or an OpenAI key pasted into frontend code;
- a payment webhook that trusts any request without checking its signature.

These are not exotic bugs. They are the first things an attacker checks, and generic scanners often miss them because they don't know how Supabase, Firebase or Indonesian payment gateways work.

VibeGuard checks specifically for these mistakes. For each problem it gives you:

- a plain-language explanation;
- an **A–F grade** for the whole app;
- a fix you can paste: SQL, code, or a prompt to give back to your AI builder.

## What it does

| Capability | Description |
| :--- | :--- |
| **URL scan** (passive) | Opens your deployed app in headless Chromium, reads the HTML, JavaScript, headers and cookies, and checks Supabase/Firebase exposure. It only uses keys the app already ships to every visitor. |
| **Repository scan** | Reads your project folder locally: secrets, keys in client code, unsafe payment webhooks, unprotected AI endpoints, and vulnerable npm dependencies. |
| **Supabase catalog check** | Optional. Connects with a read-only role to your own Supabase Postgres and inspects RLS, policies, grants and storage buckets. Table contents are never read. |
| **Grade A–F** | One score per scan with a published formula ([`docs/SCORING_SPEC.md`](docs/SCORING_SPEC.md)). Library CVEs are prioritised with CISA KEV and FIRST EPSS. |
| **Fix guidance** | Each finding comes with an explanation, a ready-to-paste fix and a prompt for your AI builder. An LLM can be added for richer explanations with your own key; this is optional. |
| **Outputs** | Pretty terminal output, JSON, and SARIF (for GitHub Code Scanning). CI-friendly exit codes. |
| **Local dashboard** | Next.js UI on `127.0.0.1:4317`: scan history, report viewer, settings, and a demo report. |
| **MCP server** | Lets AI agents (Cursor, Claude, …) run read-only scans: `scan_path`, `scan_url`, `list_rules`. |
| **Real-world corpus tools** | `corpus record` / `corpus validate` turn scans of apps you own into anonymised test fixtures (ADR-0019). |

## What can be scanned

VibeGuard has two scan modes. They see different things.

### 1. URL scan: any deployed web app (framework-agnostic)

`vibeguard scan-url <url> --i-own-this`, or the dashboard.

The URL scan looks at what the browser receives, so it works with **any frontend stack** that serves a page over public HTTPS:

- **Frameworks:** Next.js, React (Vite, CRA), Vue/Nuxt, Svelte/SvelteKit, Astro, Angular, Remix, plain HTML/JS, and output from Lovable, Bolt or v0.
- **Hosting:** Vercel, Netlify, Cloudflare Pages, Firebase Hosting, GitHub Pages, a VPS, …

| Area | Rules | What is checked |
| :--- | :--- | :--- |
| **Supabase** | `VG-SUPA-001`, `VG-SUPA-005` | Finds the project URL and the anon/publishable key in the bundle. For each table referenced with `.from("table")` (up to 25), it asks for the **row count only** with `HEAD … Prefer: count=exact`. It also detects a `service_role` / `sb_secret_` key shipped to the browser. |
| **Firebase** | `VG-FB-001`, `VG-FB-002` | Reads `firebaseConfig`. Checks whether Realtime Database, Firestore collections referenced in code (`collection(db, "x")`, `.collection("x")`, up to 15) and Storage can be read or listed anonymously. |
| **Secrets in the bundle** | `VG-SEC-001`, `VG-AI-002` | Stripe `sk_live_`/`rk_live_`, Midtrans server key, Xendit secret key, AWS access key, GitHub tokens, Resend, OpenAI, Anthropic, and PEM private keys. Public keys are allow-listed and not reported: Supabase anon, Firebase `apiKey`, Stripe `pk_`, Midtrans client key. |
| **Exposed files** | `VG-SEC-003` | Publicly downloadable `/.env` or `/.git/config`. |
| **Headers & cookies** | `VG-HDR-001`, `VG-HDR-002`, `VG-HDR-004` | Missing CSP/HSTS/X-Frame-Options/nosniff, CORS that reflects any origin with credentials, and session cookies without `Secure`/`HttpOnly`. |
| **Code exposure** | `VG-HDR-003`, `VG-ERR-001`, `VG-AI-003` | Production source maps, server stack traces in error responses, and LLM system prompts embedded in frontend code. |
| **Vulnerable JS libraries** | `VG-DEP-001` | Library versions loaded by the page, checked against the retire.js database. |

**Passive by design:** only GET/HEAD requests, at most 1 request per second per domain, and every request passes an anti-SSRF filter. Leaked secrets are never tried, and the contents of target data are never stored. Only true/false values and counts are kept.

**Limits:**
- The scanner reads the page at the URL you give and the scripts it loads. It does not log in or crawl behind authentication.
- Supabase tables and Firestore collections are found from names that appear in the frontend code.

### 2. Repository scan: your project folder

`vibeguard scan .` (or `npx @muhammadlim/vibeguard scan .`)

The repository scan reads text files locally and respects `.gitignore`. It skips `node_modules`, `dist`, `.next`, `build` and similar folders.

- **Secret detection:** works in any text file, including JS/TS, Python, Go, PHP, Ruby, Java/Kotlin, Swift, YAML/TOML/JSON, `.env*`, Dockerfile and more.
- **Other rules:** written for the **JavaScript/TypeScript** ecosystem.

| Area | Rules | Supported stacks |
| :--- | :--- | :--- |
| **Secrets in the repo** | `VG-SEC-002` | Any language. `.env.example` / `.sample` / `.template` files and obvious placeholders are ignored. |
| **`service_role` in client code** | `VG-SUPA-005` | Client files are recognised by: `"use client"`, Next.js `app/**/page.tsx`, `pages/` (non-API), `components/`, `hooks/`, `public/`, and `.vue`, `.svelte` and `.html` files. |
| **Payment webhooks without signature check** | `VG-PAY-001` | **Midtrans** (`signature_key` SHA-512 or the official SDK), **Xendit** (`x-callback-token` compared with an env value), **DOKU** (HMAC-SHA256 `Signature`). These are checked in server handlers that write to a database: Supabase `.update/.insert/.upsert`, Prisma, or raw SQL `UPDATE`. |
| **Payment status trusted from the client** | `VG-PAY-002` | Pages that read `?status=success` (or `paid`, `settlement`, `lunas`, …) from the URL and then update data. |
| **AI endpoints without auth or rate limit** | `VG-AI-001` | Server handlers that call the OpenAI SDK, `@anthropic-ai/sdk`, the Vercel AI SDK (`streamText`, `generateText`, …), DeepSeek or the Gemini API without a login check or rate limiting. If a `middleware` file exists, the finding is marked tentative. |
| **AI keys in code** | `VG-AI-002` | OpenAI and Anthropic keys in any file. |
| **Vulnerable dependencies** | `VG-DEP-002` | **npm ecosystem only:** `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`. Only package names and versions are sent to OSV. Use `--offline` to skip this check. |

**Server handlers are recognised in:**
- Next.js App Router `route.ts`;
- Next.js `pages/api/`;
- generic `api/` and `server/` folders, and `server.ts`;
- Netlify/Firebase `functions/`;
- Supabase Edge Functions (`supabase/functions/`).

**Not covered yet:**
- dependency audits for Python, Go, PHP, Ruby or Java lockfiles;
- webhook and AI-endpoint rules for non-JS backends (Django, Laravel, Rails, Spring, Go).

Secret detection still covers these languages.

### 3. Supabase catalog check: your own project

In the dashboard under **Settings → Supabase**, paste a connection string for a read-only role (the SQL to create it is provided). VibeGuard reads only Postgres catalog data inside a read-only session:

| Rule | Check |
| :--- | :--- |
| `VG-SUPA-002` | RLS disabled on a table exposed through the API |
| `VG-SUPA-003` | RLS policy that is too broad, such as `using (true)` |
| `VG-SUPA-004` | Excessive grants to `anon`/`authenticated` |
| `VG-SUPA-006` | Public storage buckets |

Credentials are encrypted with AES-256-GCM. The key lives in your OS keychain from v0.2 on, with a file fallback.

The full rule list with detection logic and test cases is in [`docs/RULE_CATALOG.md`](docs/RULE_CATALOG.md). You can also print it with `vibeguard rules list`.

## Responsible use

Scan **only apps you own or have written permission to test.** Scanning other people's systems without permission can be illegal; in Indonesia this includes the UU ITE law. The URL scan requires an explicit `--i-own-this` flag, and the dashboard requires an ownership checkbox.

## Quick start

Requires **Node.js 22 LTS**.

```bash
npx @muhammadlim/vibeguard scan .                                  # scan the current project folder
npx @muhammadlim/vibeguard install-browser                         # once, needed for URL scans
npx @muhammadlim/vibeguard scan-url https://your-app.vercel.app --i-own-this
npx @muhammadlim/vibeguard doctor                                  # check key storage, Chromium, data folder
```

### CLI reference

| Command | Purpose |
| :--- | :--- |
| `vibeguard scan [folder]` | Scan a project folder (default `.`) |
| `vibeguard scan-url <url> --i-own-this` | Passive scan of a public URL you own |
| `vibeguard ui [--port N]` | Start the local dashboard on `127.0.0.1` (from npm in v0.2) |
| `vibeguard install-browser` | Download Chromium for URL scans (add `--with-deps` on Linux if system libraries are missing) |
| `vibeguard doctor` | Show key source, keychain, Chromium, version and data-folder permissions |
| `vibeguard corpus record <url>` / `corpus validate [dir]` | Record anonymised real-world test cases |
| `vibeguard mcp` | Run the MCP server over stdio |
| `vibeguard rules list` | List all rules |

| Option | Meaning |
| :--- | :--- |
| `--format pretty\|json\|sarif` | Repeatable. More than one format needs `--output`. |
| `--output <file>` | Write results to a file (`.json` / `.sarif` / `.txt` suffixes) |
| `--fail-on critical\|high\|medium\|low\|none` | Threshold for a failing exit code (default `high`) |
| `--offline` | No network requests (skips the OSV dependency check) |

**Exit codes:**

| Code | Meaning |
| :--- | :--- |
| `0` | Clean |
| `1` | Findings at or above the threshold |
| `2` | Partial scan |
| `3` | Usage error |
| `4` | Internal error |

To dismiss a reviewed false positive, add its fingerprint to `.vibeguardignore`.

### GitHub Code Scanning

```bash
npx @muhammadlim/vibeguard scan . --format sarif --output vibeguard
```
Upload `vibeguard.sarif` with `github/codeql-action/upload-sarif`.

## Local dashboard

From a clone, until v0.2 is released:

```bash
pnpm install
pnpm --filter @vibeguard/collector exec playwright-core install chromium-headless-shell   # once
pnpm dev                                                                                  # or: pnpm build && pnpm start
```

The terminal prints a link like `http://127.0.0.1:4317/?token=…`. Open that link.

The dashboard only accepts requests from this machine that carry the local token. It also checks the Host and Origin headers, which protects against CSRF and DNS rebinding. This is a protection layer, not an account system.

Data is stored in `~/.vibeguard/` (change it with `VIBEGUARD_DATA_DIR`), with 90-day retention. To back up, copy the folder.

No app to scan yet? Open **Demo report**: it runs the real rules against the built-in corpus of deliberately vulnerable sample apps.

### Optional: AI explanations (bring your own key)

Set `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL` to any OpenAI-compatible endpoint, such as OpenAI, DeepSeek or a local Ollama. Without them, VibeGuard uses its built-in explanations. Only redacted finding text is sent to the LLM. Secrets and target data are never sent.

## MCP (Cursor, Claude, …)

```json
{ "mcpServers": { "vibeguard": { "command": "npx", "args": ["-y", "@muhammadlim/vibeguard", "mcp"] } } }
```

All tools are read-only:
- `scan_path`;
- `scan_url` (requires `i_own_this: true`);
- `list_rules`.

Output is wrapped as untrusted data, and text that comes from the target is filtered to resist prompt injection.

## Docker (optional)

```bash
docker build -t vibeguard .
docker run --rm -p 127.0.0.1:4317:4317 -v vibeguard-data:/data --read-only --tmpfs /tmp vibeguard
```

Open the token link printed in `docker logs <container>`.

- The container runs as a non-root user with a read-only filesystem.
- Map the port **only** to `127.0.0.1`, and keep it at **4317:4317**: the Host guard accepts only that port.
- The image is about 1.3 GB, mostly Chromium and its system libraries.
- If `docker build` hangs at `apt-get update`, try `docker build --network host -t vibeguard .`.

## Security notes

- **Chromium sandbox:**
  - VibeGuard tries to run Chromium with its sandbox.
  - On systems that restrict user namespaces, such as Ubuntu 24.04+ with AppArmor, it falls back to no sandbox and shows a warning in **Settings**.
  - All browser requests still go through the anti-SSRF filter and are limited to GET/HEAD.
  - Set `VIBEGUARD_CHROMIUM_SANDBOX=1` to require the sandbox, or use Docker for extra isolation.
- **Key storage:** credentials are encrypted with AES-256-GCM. From v0.2, the key is kept in the OS keychain: macOS Keychain, Windows Credential Manager or Linux Secret Service. If no keychain is available, VibeGuard falls back to a file and shows a warning.
- **Releases:** published from GitHub Actions through npm Trusted Publishing (OIDC) with provenance. No long-lived npm token exists.
- **Vulnerabilities in VibeGuard itself:** please report privately; see [`SECURITY.md`](SECURITY.md).

## Project structure

| Folder | Contents |
| :--- | :--- |
| `apps/web` | Local dashboard (Next.js) |
| `apps/worker` | Scan engine |
| `packages/cli` | The `vibeguard` CLI, MCP server and npm package |
| `packages/collector` | Headless Chromium page collector |
| `packages/rules` | Rules, rule metadata and test corpus runner |
| `packages/core` | Finding schema, secret redaction, fingerprints, A–F scoring |
| `packages/db` | Local SQLite database and migrations |
| `packages/queue` | Local job queue (SQLite) |
| `packages/supabase` | Supabase catalog checks and credential encryption |
| `corpus/` | Test fixtures (synthetic now, real-world cases per ADR-0019) |
| `docs/` | PRD, architecture, ADRs, rule catalog, scoring spec, threat model |

## Development

Prerequisites: Node **22 LTS** (see `.nvmrc`) and pnpm 11. Docker is **not** required.

```bash
pnpm install          # also installs the gitleaks pre-commit hook
cp .env.example .env  # optional; every variable has a default
pnpm test
```

| Command | Purpose |
| :--- | :--- |
| `pnpm test` / `pnpm typecheck` / `pnpm lint` | Code checks |
| `pnpm ci:local` | The same checks as CI: secrets, dependency vulnerabilities (OSV), licenses and SBOM. Docker images are used when a tool binary is missing. |

Repository safeguards:
- A gitleaks pre-commit hook blocks commits that contain secrets.
- CI fails on AGPL, ELv2 or SSPL dependencies, or on dependencies with an unclear license.
- CI runs VibeGuard against its own repository.

### Releasing

1. Bump the version in `packages/cli/package.json` and `CHANGELOG.md`.
2. Run `git tag vX.Y.Z && git push origin vX.Y.Z`.

The release workflow runs the tests, publishes to npm with provenance, and creates the GitHub Release.

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md) (DCO, passive-mode rules, test corpus) and [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md). Changes are listed in [`CHANGELOG.md`](CHANGELOG.md).

## License

[Apache License 2.0](LICENSE). Third-party components and data are listed in [`THIRD_PARTY.md`](THIRD_PARTY.md) and [`NOTICE`](NOTICE).
