# Local validation

Use this reference when source changes require static or E2E validation. Documentation-only changes follow the scoped validation in [AGENTS.md](../AGENTS.md).

## Environment contract

Fresh worktrees often need repo-local env setup before static validation succeeds. If required env vars are missing, report that as `VALIDATION_BLOCKED_ENV`, not `VALIDATION_FAIL`.

Validation command classes:

- `pnpm lint`
- `pnpm check --fail-on-warnings`
- `pnpm test`
- `pnpm test:e2e`

The Code Quality workflow runs `pnpm check --fail-on-warnings`, `pnpm lint --max-warnings 0`, and `pnpm test` on every pull request and every push to `main`, so a local pass of those commands predicts CI. `pnpm test` needs no env values. `pnpm lint` is the formatting gate (`prettier --check .` then ESLint); `pnpm format` rewrites files and exits 0, so it never proves formatting.

For static validation (`pnpm check --fail-on-warnings`), require:

- `PUBLIC_SUPABASE_URL`
- `PUBLIC_SUPABASE_ANON_KEY`
- `ACCOUNT_DELETION_REAUTH_ISSUER`
- `ACCOUNT_DELETION_REAUTH_AUDIENCE`
- `ACCOUNT_DELETION_REAUTH_PRIVATE_KEYS`
- `ACCOUNT_DELETION_REAUTH_ACTIVE_KID`

Browser journeys use a fresh loopback SvelteKit server and synthetic identities, without a test account, service key, or external base URL. Install Chromium with `pnpm exec playwright install chromium` or set `PLAYWRIGHT_CHROME_CHANNEL=chrome` for installed Chrome. Run `pnpm test:e2e` or select `--project=public` or `--project=member`. See [the test boundary](../tests/e2e/README.md).

Repo-local helpers:

```bash
pnpm worktree:bootstrap   # copy example env files and print required keys
pnpm worktree:bootstrap --link-env [primary-checkout]   # symlink .env and .env.test from the primary checkout (never overwrites)
pnpm env:check            # verify static validation env values
pnpm env:check:e2e        # show browser prerequisites
```

Rules:

- Placeholder values may unblock static validation, but they do not prove runtime or E2E behavior.
- Do not auto-copy secrets from outside the repo into a worktree. `--link-env` is the explicit, opt-in exception for managed worktrees: it symlinks (not copies) the primary checkout's git-ignored `.env` and `.env.test`.
- Do not describe this helper as a fix for detached-worktree module-resolution or stale temp-path install bugs. That is a separate reliability issue.

Reporting guidance:

- `VALIDATION_PASS`
- `VALIDATION_FAIL`
- `VALIDATION_BLOCKED_ENV`
- `VALIDATION_BLOCKED_SERVICE`
- `VALIDATION_CI_PENDING`
