# Security Policy

VibeGuard is a security tool, so we take vulnerabilities in VibeGuard itself seriously.

## Reporting a vulnerability

**Do not open a public issue for security vulnerabilities.** Report privately through [GitHub private vulnerability reporting](https://github.com/sakeeo/vibeguard/security/advisories/new) (**Security → Report a vulnerability**).

Please include:
- the VibeGuard version (`vibeguard version`) or commit, and how you run it (CLI, dashboard, MCP, Docker);
- your OS and Node.js version;
- minimal reproduction steps and the impact;
- whether the issue is already known to anyone else.

We aim to acknowledge reports within **7 days** and to keep you updated while a fix is prepared. This is a volunteer, open-source portfolio project, so there is **no SLA and no bug bounty**. With your permission, we will credit you in the release notes.

## Supported versions

Only the **latest release on npm** ([`@muhammadlim/vibeguard`](https://www.npmjs.com/package/@muhammadlim/vibeguard)) and the `main` branch receive security fixes. Please upgrade before reporting.

## Scope

**In scope:**
- **Local dashboard** (`apps/web`, `vibeguard ui`): bypass of the Host, token or Origin checks; XSS from scanned content; access from another machine or origin.
- **Scan engine and page collector:**
  - SSRF, meaning access to internal networks, loopback or cloud metadata;
  - any request to a target other than GET/HEAD;
  - exceeding the rate limit.
- **Secrets and data handling:**
  - leaks of secrets or target data into the database, logs, exports, SARIF/JSON output, corpus fixtures, or the optional LLM;
  - weaknesses in credential encryption (AES-256-GCM);
  - weaknesses in key storage: the OS keychain, the file fallback, or migration.
- **MCP server:**
  - prompt injection that gets past output filtering;
  - any tool that can modify something.
- **Release supply chain:** the GitHub Actions workflows and npm publishing (Trusted Publishing with provenance).

**Out of scope:**
- Vulnerabilities in third-party apps you scanned with VibeGuard. Report those to the app owner.
- Attacks that require full control of the user's machine or account.
- The Chromium sandbox being unavailable on hosts that restrict user namespaces. This is documented, and VibeGuard shows a warning in that case.
- False positives or missed detections. Open a regular issue with the "Peringatan palsu / aturan meleset" (false positive / missed rule) template.

## Verifying releases

Every release since v0.1.3 is published from GitHub Actions through npm Trusted Publishing, with no long-lived npm token. Each release has a provenance statement. To verify the signatures and provenance of your installed packages, run:

```bash
npm audit signatures
```

## Responsible use

Scan only apps you own or have written permission to test. See *Responsible use* in the [README](README.md).
