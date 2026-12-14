# Browser journeys

Run `pnpm exec playwright install chromium` then `pnpm test:e2e`. Alternatively use
`PLAYWRIGHT_CHROME_CHANNEL=chrome pnpm test:e2e` with an installed Chrome.
Run just `pnpm test:e2e --project=public` or `--project=member` to narrow the scope.

Playwright starts the app at 127.0.0.1:5187, never reuses a running app and does not
accept an external base URL. The test server directs Supabase and Parchment to a
loopback fixture on an ephemeral port. Each member test gets a different synthetic
session. No magic links, saved credentials, shared test account or database cleanup.
The browser exercises the real route guards, page loads, app relays and Svelte components.
A synthetic chat stream tests rendering, not the model's choice of tools.

These checks do not establish that production login, Parchment writes, pricing
calculations or model behavior work. Verify service contracts in Parchment and model
behavior in CoffeeBench. Keep any live checks off the PR path and use disposable
non-production data. Never point this harness at a live backend.

Before making Browser journeys required, inspect repeated clean CI runs on main
and PRs without retries and verify an intentional UI regression fails the check.
