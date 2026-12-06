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

For E2E (`pnpm test:e2e`), also require:

- `SUPABASE_SERVICE_ROLE_KEY`
- `E2E_TEST_EMAIL`
- `E2E_TEST_USER_ID`
- `PLAYWRIGHT_BASE_URL` (optional, defaults to localhost)
- `E2E_EMPTY_BATCH_CLEANUP` (optional). The teardown removes the empty roast batches created during the run. `all` also removes the empty batches earlier runs left on the test account.

Repo-local helpers:

```bash
pnpm worktree:bootstrap   # copy example env files and print required keys
pnpm worktree:bootstrap --link-env [primary-checkout]   # symlink .env and .env.test from the primary checkout (never overwrites)
pnpm env:check            # verify static validation env values
pnpm env:check:e2e        # verify E2E-specific env values
```

Rules:

- Placeholder values may unblock static validation, but they do not prove runtime or E2E behavior.
- Do not auto-copy secrets from outside the repo into a worktree. `--link-env` is the explicit, opt-in exception for managed worktrees: it symlinks (not copies) the primary checkout's git-ignored `.env` and `.env.test`.
- `.env.test` values override `.env` for E2E (`override: true`), so a placeholder in `.env` cannot shadow a real test credential.
- On hosts where `playwright install chromium` has no build (e.g. Ubuntu 26.04), set `PLAYWRIGHT_CHROME_CHANNEL=chrome` to use the installed Google Chrome. The channel applies only to the `setup` and `chromium` projects; `firefox` and `webkit` ignore it.
- Do not describe this helper as a fix for detached-worktree module-resolution or stale temp-path install bugs. That is a separate reliability issue.

Reporting guidance:

- `VALIDATION_PASS`
- `VALIDATION_FAIL`
- `VALIDATION_BLOCKED_ENV`
- `VALIDATION_BLOCKED_SERVICE`
- `VALIDATION_CI_PENDING`
