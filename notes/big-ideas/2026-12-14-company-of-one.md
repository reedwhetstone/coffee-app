# Purveyors as a company of one

**Strategy proposal · December 14, 2026 · For review**

**Decision requested:** Make useful public coffee tools the primary way people find Purveyors. Operate the business through scheduled investigations that earn the right to implement changes. Give the founder decisions about outcomes, not a stream of tasks.

The constraint is roughly an hour a day, often less. The test is whether the founder can step away for two weeks and return to a functioning product, a trustworthy account of what changed and a manageable set of decisions. This is a design target, not a claim about current reliability. No social posting routine, standing team of agents or weekly editorial obligation should be necessary for growth.

**First bets:** Change how scraper findings become work. In parallel, measure whether a public cost calculator leads roasters to live offers. Neither requires finishing a new admin dashboard first.

This proposal does not change production, grant merge or publication authority, or activate jobs. The [product vision](../PRODUCT_VISION.md) owns direction and [DEVLOG](../DEVLOG.md) owns priority. The adoption section identifies what accepting this would change.

## Protect attention without rationing engineering

Investigate broadly. Implement when there is a defensible reason to change something. Package by what a reviewer can safely decide together. These are three separate choices.

### When does a finding justify code?

Before changing code, answer four questions in the working evidence, not a new approval form:

1. **What is wrong?** Show the observed and expected behavior, where the truth comes from and whether an existing change already addresses it. Missing supplier data is not automatically a parser bug.
2. **Who is affected?** Identify the buyer decision, data contract, recurring operating cost or failure risk. Include affected records or sources when known. A single wrong price can matter more than hundreds of blank optional fields.
3. **Why act now?** Weigh severity, recurrence, spread and the cost of waiting against the chance of damaging correct behavior and the cost of maintaining another exception.
4. **How will we know?** Specify the smallest complete correction, both failing and valid examples, affected consumers and the post-deployment check. If proof is missing, investigate before guessing.

Use judgment, not an additive score or a minimum record count:

- **Act now:** Credible material harm such as a missing supplier catalog, incorrect purchasable price or destructive overwrite. Investigate immediately, contain within authority and prepare the full correction. Escalate an unresolved material risk without waiting for a digest.
- **Package:** Verified, low-risk, nonurgent defects with a repeatable pattern or useful collective impact. Retain examples for the next routine review. Fix a common cause where justified.
- **Watch:** Ambiguous, isolated or weakly valuable cases. Keep a short evidence pointer, a specific reconsideration trigger and a review date in the existing audit history. Revisit if the pattern spreads, recurs or affects a decision. Drop obsolete examples. Do not create tickets for every observation.
- **No change:** Correct source omission, expected behavior, resolved issue, or an exception whose maintenance cost exceeds its benefit. A clean audit is a successful outcome. Do not hunt for a substitute fix.

A decision to implement is not permission to merge. Once warranted, do the engineering properly, including necessary refactors, dependent PRs, tests and independent rollback paths. There is **no quota or ceiling** on findings, experiments, PRs or decisions. A backlog changes how we present work, never the standard of correctness.

### Pilot: morning scraper audit, weekly maintenance review

Keep daily detection and urgent recovery. For routine candidates, group observations by underlying defect and affected contract across runs. Start with a weekly review of the evidence, not a weekly requirement to ship. Recheck the current source, main branch and open fixes before coding. If no durable improvement is justified, produce no package. Promote a finding immediately if its impact changes.

Use **one maintenance PR** when the fixes make one understandable promise, share a risk level, can be validated together and can safely ship and roll back together. Give each case a focused commit or fixture, before/after evidence and a check that correct records stay correct. Run the combined suite as well as targeted checks. Never mix unrelated work just because it happened this week.

Use **one decision brief with separate PRs** when a single outcome crosses deployment, proof or rollback boundaries. Show dependency order, separable risks and which heads are ready. If a package becomes hard to explain, split it. Do not hold urgent work behind cosmetic cleanup or hide a risky migration in a maintenance bundle. A summary does not replace per-PR validation, required review or explicit merge authorization.

**Worked example, December 14:** The scraper repository had 18 open PRs at inspection, not necessarily 18 actionable defects. These are triage candidates, not verdicts on the diffs.

- [#684](https://github.com/reedwhetstone/coffee-scraper/pull/684) and [#687](https://github.com/reedwhetstone/coffee-scraper/pull/687) both concern prose mistaken for producer names. Check them together against valid producer names and known false positives. If proof and rollback align, future cases like these belong in a producer attribution package.
- [#686](https://github.com/reedwhetstone/coffee-scraper/pull/686) and [#688](https://github.com/reedwhetstone/coffee-scraper/pull/688) concern cultivar identity. Review as one question, but check downstream matching separately. If matching changes carry distinct risk, preserve separate PRs.
- [#683](https://github.com/reedwhetstone/coffee-scraper/pull/683) concerns a supplier storefront move. If current collection is broken, restore coverage independently now. Do not wait for a metadata package.

For the existing queue, first classify each head as ready for review, dependent, needs correction, superseded or uncertain against current main and fresh evidence. Present related heads together. Preserve existing reviews; no mass rebases, closures, squash replacements or merges just to lower the count.

**Illustrative founder brief:**

> **Producer attribution:** Recommend reviewing #684 and #687 together. Both target prose stored as producer names. The risk is dropping legitimate names. Before approval, require a combined replay with valid-name controls. If those results are missing, the next action belongs to automation, not the founder.

After deployment, check the next applicable scrape for the intended improvement and unexpected losses. Reopen the investigation on regression or missing proof. Compare the pilot with the preceding review period: founder review minutes and interruptions, age of material defects, coverage loss, escaped regressions and time to recovery. If fewer notifications come at the cost of slower recovery or harder reviews, change the grouping. PR count is diagnostic, never a success target.

## Distribution through useful public answers

Start with a roaster's question: **What will this bag actually cost me per roasted pound?** A calculator can answer it before signup and give someone a reason to look at live coffee. A generic landing page cannot demonstrate the same value.

### First experiment: a green-to-roasted cost calculator

- Accept green weight, price, freight and expected roast loss. Clarify units and whether price is per pound or for the lot. Show the arithmetic, assumptions and exclusions. Keep private inputs local; do not log prices, freight or quantities.
- For example, 10 lb at $6/lb plus $8 freight with 15% loss yields 8.5 lb and $8 per roasted pound before labor, packaging and overhead. Reject invalid weights and loss at or above 100%. Unknown freight is not free shipping.
- Give the result a useful next action: inspect live offers, or use an eligible public offer as the starting point. Do not imply a supplier quote, invent shipping or extrapolate a bulk tier to a smaller order.
- Verify mobile completion, accessible inputs, arithmetic and error cases, an indexable explanation, canonical URL, internal links and the catalog handoff. Reuse existing price and quantity semantics rather than inventing a second price engine.

**Measure the question, not just traffic.** Observe eligible human landings, valid calculations, subsequent offer views and later returns where consent and identity allow. Separate direct and search traffic, internal use and bots. Use an anonymous, scoped journey only where permitted. Show raw counts and denominators. Missing attribution is unknown, not zero.

Check indexing and instrumentation after launch. Review the first four weeks of usable observations. No impressions suggests checking discovery and search demand; starts without results suggest input friction; results without offer views call for a better sourcing connection. Repeat use or downstream offer exploration justifies testing the next related tool. Sparse data warrants a longer observation window or direct user feedback, not a fictitious conversion conclusion or a rollout to hundreds of pages.

### Expand only where evidence supports it

- **Explore:** Stable origin, process and supplier pages with current availability, representative offers and honest historical coverage.
- **Compare:** Curated questions such as washed versus natural prices within one origin. Match time, quantity, currency and population. Show counts and uncertainty. A changing supplier mix is not evidence that individual prices moved.
- **Calculate:** Extend validated economics into quantity breakpoints, shipping scenarios and margin calculations where users show demand.
- **Distribute:** Provide durable links, accessible charts and appropriate structured data. Consider attributable embeds, documented API examples and publishable datasets where rights, maintenance cost and observed use support them. No assumed right to redistribute supplier data.

Prefer one canonical page per distinct question, not every filter permutation. Check existing pages for overlap. Only index useful, adequately supported views. Explain missing or stale coverage and suppress unsupported conclusions. Search indexing is a hypothesis about discovery, not a promise of traffic.

The existing [catalog comparison](../../src/routes/catalog/compare/+page.server.ts) requires sign-in and uses noindex. Keep it that way. Public tools answer bounded questions; arbitrary lot comparisons, saved intent, personal inventory and premium analysis stay under their existing rules. Respect [ADR-005](../decisions/005-catalog-access-level-positioning.md) and [ADR-014](../decisions/014-public-wholesale-inclusive-discovery.md). Any entitlement expansion needs an explicit decision first.

### Let weekly insights emerge from the tools

Reuse proven calculations and views. Each potential finding needs a reproducible comparison, eligible population, observation window, freshness, sample coverage and source link. Check for missing suppliers, extraction changes and shifts in mix before ranking a movement. Never turn a broken scrape into market news.

For example, a lower median among current Ethiopian offers and a price drop on the same lots are different statements. If the matched lots are flat, show an assortment change only if supported, not a price-drop headline.

Deterministic checks establish the facts. AI can investigate anomalies, rank relevance and suggest explanations, not invent causes or fill slots. A weekly panel can link back to the underlying chart and update or withdraw stale findings. With no defensible insight, show the last verified date and no new claim. Prove this on historical examples and quiet weeks before any public release.

This is a candidate replacement for the newsletter as a growth channel, not another editorial commitment. Keep existing reader, consent, suppression and paid obligations intact. Any email notification or change to a promised service requires a separate decision. Deeper essays remain useful when there is something worth saying.

## Run the business by exception

**Purveyors holds business evidence. OpenClaw coordinates work. Discord carries decisions.** Extend the [existing admin surface](../../src/routes/admin/+page.svelte) for investigation. Do not build a second GitHub, embed agent credentials in the website or require the founder to monitor another inbox.

Start with a read-only admin overview. For every measure show source, time window, freshness and missing coverage. Enforce admin access server-side; expose aggregates, not personal activity trails. Verify denial for non-admins and correct behavior when a source is unavailable. Reuse existing instrumentation before adding collectors.

- **Growth:** Search Console impressions and clicks where connected, landing pages, useful actions and onward offer views.
- **Product:** Return usage, unsuccessful searches, trial starts and paid conversion, with explicit cohort definitions and small-sample caveats.
- **Operations:** Supplier freshness, known gaps, material incidents, unresolved decisions and links to supporting evidence. Missing audit results must not look healthy.
- **Economics:** Reconcile subscriptions and receipts with billing records. Separate actual hosting and inference costs from estimates. Track founder review time with a lightweight estimate, not a new timesheet.
- **Research:** Only once useful, expose candidate insights, supporting views and reasons for withholding claims.

The first view needs only the public journey, source health and outstanding decisions. Add other sections when they change a decision. No dependency on a complete financial dashboard or a new agent runtime.

### Operating rhythm

- **Daily:** Existing data audit investigates and routes findings. Escalate credible material data corruption, customer harm, security exposure, service failure or unusual spend promptly. Group repeated symptoms by incident; resurface meaningful changes, not duplicate alerts.
- **Weekly:** Run read-only growth, product and business analysis as parts of one review. Compare outcomes, check whether previous changes helped and recommend action only where evidence supports it. No automatic conversion of an interesting metric into a feature PR.
- **As warranted:** Research evaluates candidate insights once the underlying views are reliable. New experiments need a hypothesis, owner, observable outcome and a decision about continuing, changing or retiring them.

Send one routine digest with material changes, recommendations, consequences of waiting and links. Surface all time-sensitive decisions. Group routine ones by outcome and retain visible aging for deferred items. State what automation is resolving without asking for a vote. If nothing needs attention, keep the evidence available without manufacturing a notification.

If the founder is away, continue authorized monitoring, testing and preparation. Preserve unfinished work, keep urgent escalation available and never interpret silence as approval. On return, summarize current risks and decisions, not fourteen daily transcripts.

## Adoption and boundaries

If accepted, reconcile [DEVLOG](../DEVLOG.md) before implementation. Keep market integrity and freshness prerequisites. Move measurable public utility discovery ahead of additional newsletter delivery work, make weekly insights conditional on reliable comparisons, and reconcile the weekly publishing target with the [blog strategy](../BLOG_STRATEGY.md). Do not silently cancel existing commitments, scheduled jobs or in-flight work.

Two outcomes can proceed independently:

1. **Reduce review friction.** In the operations repository, align the scraper skill, scheduled instructions and reporting with the evidence gate. Replay representative audit findings including a no-change day, recurring minor errors and an urgent outage. Triage the existing PR queue without rewriting it. Prove that urgent work bypasses batching and that one decision can still require several PRs.
2. **Test discovery end to end.** Inventory current acquisition data and public routes, establish a usable baseline, then ship the calculator with measurement and a minimal admin readout. Use the result to decide which comparisons deserve investment. Defer a broad dashboard, new standing agents and an editorial pipeline.

Coffee-scraper owns collection truth. Parchment owns shared calculations and access contracts. Coffee-app owns public experiences and admin presentation. Operational procedures belong in openclaw-ops, not the product runtime. Each change follows its own repository review and release rules. This proposal confers no new authority over production writes, spending, sending, publishing or merging.

**Success:** More people use Purveyors to make a sourcing decision and come back, without founder effort rising proportionately. Track that alongside data integrity, operating cost and time to resolve material failures. If a process generates more supervision than value, simplify or retire it.
