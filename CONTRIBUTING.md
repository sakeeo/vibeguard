# Contributing to VibeGuard

Thank you! These contributions are all very welcome:
- detection rules;
- corpus test cases;
- false-positive fixes;
- documentation and translations.

## Setup

Requires Node.js **22 LTS** (see `.nvmrc`) and pnpm 11.

```bash
pnpm install                                                                            # also installs the gitleaks pre-commit hook
pnpm --filter @vibeguard/collector exec playwright-core install chromium-headless-shell  # once, for URL scans
pnpm test && pnpm lint && pnpm typecheck
```

Docker is only needed for the Supabase integration tests: the tests start Postgres 16 automatically.

## Ground rules

1. **Deterministic findings.** Whether something is a vulnerability is decided only by patterns, parsers or HTTP checks. An LLM must never decide a finding (NFR-01); it may only explain one.
2. **Passive mode.**
   - Requests to a target are GET/HEAD only, through the safe fetcher (anti-SSRF, rate limit).
   - Target data must never be stored or logged (FR-12). Store booleans and counts only.
   - Secrets are always redacted (FR-11), and a found secret is never tried.
3. **Every new rule needs positive and negative test cases.**
   - Add them as `corpus/<name>/fixture.json`.
   - Write dummy secrets as placeholders (`{{STRIPE_SECRET}}`, `{{SERVICE_ROLE_JWT:ref}}`, …). The test runner assembles them, so no real-looking secret pattern ever lands in the repo.
4. **Licenses.**
   - No dependencies licensed AGPL, ELv2 or SSPL, or without a clear license.
   - No Semgrep rule sets (ADR-0003).
   - CI enforces both.
5. **User-facing text** (findings, fixes, dashboard) is currently written in plain Bahasa Indonesia. Developer documentation is in English.

## Real-world corpus (ADR-0019)

Real-world cases measure false-positive rates on real apps. Allowed sources:

- **S1:** your own deliberately vulnerable apps;
- **S2:** open-source vulnerable labs run locally, such as OWASP Juice Shop;
- **S3:** public repositories scanned statically.

**Never record a third-party app** without written permission.

```bash
vibeguard corpus record https://your-app.example --name my-case --source S1 \
  --origin "Lovable + Supabase" --labelled-by "Your Name" --i-own-this
vibeguard corpus validate corpus
```

1. The recorder anonymises domains, secrets, emails and Supabase/Firebase project refs. If anything sensitive remains, it refuses to write the case.
2. Fill in `expect.present` / `expect.absent` **by hand** from what you know about the app. Never copy the scanner's own output into the labels.
3. Set `"status": "labelled"` in `metadata.json`.

**Local S1 labs (no deploy).** `labs/s1/` contains small deliberately vulnerable apps. Each lab has a `lab.json` with headers, routes and the expected labels from its design. A local server serves them, and the same recorder captures them. A test-only fetcher maps every host to `127.0.0.1`, so nothing leaves your machine. Secrets in labs are `{{PLACEHOLDERS}}`, filled with random values at serve time. To re-record:

```bash
VG_RECORD_LABS=1 pnpm vitest run packages/cli/src/labs.record.test.ts
```

## Pull requests

- Branch from `main`. Keep PRs small and focused.
- Make sure `pnpm test`, `pnpm lint`, `pnpm typecheck` and `pnpm build` pass. CI also runs:
  - a secret scan of the full history;
  - OSV and license checks;
  - VibeGuard's self-scan;
  - a smoke test of the npm tarball;
  - keychain tests on Linux, macOS and Windows.
- Fill in the PR template, including the impact on false positives.

## Developer Certificate of Origin (DCO)

We use the [DCO](https://developercertificate.org/), not a CLA (ADR-0014). Sign off every commit:

```bash
git commit -s -m "feat(rules): ..."
```

This adds `Signed-off-by: Your Name <email>`, certifying that you have the right to submit the contribution under Apache-2.0.

## Releases (maintainers)

1. Bump the version in `packages/cli/package.json` and `CHANGELOG.md`.
2. Run `git tag vX.Y.Z && git push origin vX.Y.Z`.

The release workflow then:
- checks that the tag matches the package version;
- runs the tests and the tarball smoke test;
- publishes to npm with provenance through Trusted Publishing (no tokens);
- creates the GitHub Release.

## Repository layout

See the table in the [README](README.md) and the architecture documents in [`docs/`](docs/):
- rule catalog: [`docs/RULE_CATALOG.md`](docs/RULE_CATALOG.md);
- scoring formula: [`docs/SCORING_SPEC.md`](docs/SCORING_SPEC.md).

By participating, you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
