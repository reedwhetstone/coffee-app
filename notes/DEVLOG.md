# Purveyors Canonical Backlog

> **Single source of truth:** This is the only cross-product, ordered backlog for
> Purveyors. Product ideas, ADRs, implementation plans, PR audits, and repo-local
> checklists provide evidence and acceptance criteria, but they do not establish
> priority. Add, reorder, close, or split work here first.

**Owner:** Purveyors product ecosystem

**Canonical repo:** `coffee-app`

**Canonical path:** `notes/DEVLOG.md`
**Last full reconciliation:** 2026-08-29

**Distribution priorities updated:** 2026-12-14

## How to use this backlog

- Keep entries at program or independently shippable outcome level. Put detailed
  acceptance criteria in the linked plan owned by the implementing repo.
- When work ships, remove its entry after recording the durable result in the
  relevant plan, ADR, release notes, or PR. Do not maintain a completed section.
- Before starting work, confirm the linked plan still matches production and
  split the next mergeable slice in the repo that owns the behavior.
- GitHub PRs represent work in flight, not a second backlog. Open drafts and stale
  PRs should be resolved under the corresponding entry below.
- Archived notes and unchecked acceptance checklists are historical evidence, not
  automatically active work.

## P0: Restore trust in the market-data and platform foundation

- [ ] **Complete Market Index aggregate recovery.** Coffee-scraper PR #374 restored
      the reviewed all-source aggregate publication path and merged on 2026-07-21.
      Confirm the production revision, run the bounded Jul 13 to deployment backfill
      for eligible aggregates, and verify fresh `price_index_snapshots`, period
      changes, market summary, supplier stats, metadata index, and non-empty market
      signals. Do not advance Signal-dependent Wire or Radar reads until freshness and
      health checks pass. Plans:
      `notes/implementation-plans/2026-07-16-market-publication-recovery-and-activation.md`
      and `notes/implementation-plans/2026-07-13-market-publication-continuity-program.md`.

- [ ] **Audit and retire headless-cutover deployment debt.** Trace coffee-app,
      Parchment API on Render, the published SDK, Purveyors CLI, Vercel, and production
      database contracts after the recent API-first extraction. Produce a concrete
      inventory of obsolete coffee-app `/v1` or direct-Supabase paths, stale Render
      deployment assumptions, compatibility proxies, duplicated business logic,
      missing canaries, and migrations that shipped in code but not production. Turn
      verified gaps into small repo-owned slices. Starting references:
      `notes/decisions/007-headless-api-extraction-web-as-reference-client.md`,
      `notes/ARCHITECTURE.md`,
      `notes/implementation-plans/2026-07-22-coffee-app-supabase-data-boundary-retirement.md`,
      `notes/implementation-plans/2026-07-01-span-b-legacy-v1-catalog-proxy.md`, and
      `notes/implementation-plans/2026-07-04-catalog-shell-performance-headless-plan.md`.
      Shipped coffee-app consumer slices now cover sourcing briefs (#500), tracked
      lots (#501), chat price index (#503), API usage (#504), chat similarity (#505),
      analytics price history (#506), the legacy green-inventory tool (#508), and
      authenticated Portfolio reads (#509). Authenticated tasting reads already use
      the SDK; the obsolete direct-Supabase helper is removed by the current tasting
      boundary cleanup.
      Manual inventory PR #507 was closed after repeated review showed batch
      transaction semantics belonged upstream; Parchment PR #133 is the replacement
      prerequisite. Continue with independently mergeable consumers while that
      upstream contract is reviewed. The accepted [coffee-app PR #552](https://github.com/reedwhetstone/coffee-app/pull/552)
      is now the active ordered plan for the remaining cutover. Its first
      implementation slice is Phase 0, the manual-batch and catalog reservation
      lifecycle correction, including owner-scoped normalized-payload recovery and
      the typed reserve/commit/status contract. Do not advance to later consumer
      slices until that proof and the named upstream gates are satisfied. PR #552
      supersedes the July terminal-boundary plan while preserving that document as
      historical capability evidence.

- [ ] **Finish the scalar entitlement cutover safely.** The Parchment and
      coffee-app consumer changes have landed; complete the production observation,
      reconciliation, destructive-migration preflight, schema contraction, and
      coffee-app/Parchment/CLI/billing/chat canaries. Do not remove rollback
      compatibility until both independently deployed consumers are proven live.
      Plan: `notes/implementation-plans/2026-07-18-scalar-app-role-cutover.md`.

- [ ] **Run a cross-repo keystone and ADR alignment audit.** Reconcile
      `PRODUCT_VISION.md`, coffee-app ADRs, Parchment PADRs, scraper decisions,
      CLI ADRs, READMEs, AGENTS files, public docs, billing copy, and deployment docs.
      Resolve contradictions in ownership, route boundaries, entitlements, pricing,
      product names, source counts, publication semantics, and migration authority.
      Add explicit cross-repo references where a decision is owned elsewhere.

## P1: Build the distribution and revenue engine

Follow the [company-of-one strategy](big-ideas/2026-12-14-company-of-one.md).
These two pilots are independent. Neither changes P0 integrity requirements.

- [ ] **Reduce the cost of reviewing scraper repairs.** OpenClaw operations owns
      daily evidence triage, immediate handling of material failures, weekly
      grouping by shared proof and rollback, and one review brief per outcome.
      Compare review effort, recovery time, coverage and regressions with the
      preceding period. No implementation quotas or changes to merge authority.
- [ ] **Test discovery through the cost of a roasted pound.** Start from the
      [acquisition audit](marketing-audits/2026-12-14-discovery.md). Repair
      docs metadata, review sitemap exclusions, and reconcile analytics disclosure
      with actual behavior before linking events. Verify measurement before
      interpreting traffic. Ship a public green-to-roasted cost calculator with a live-offer handoff, scoped
      aggregate measurement and a minimal admin readout. Do not collect private
      calculator inputs. Review four usable weeks before expanding to related
      origin, supplier or process views. No broad admin rebuild prerequisite.
- [ ] **Derive a weekly web panel only from proven views.** Require reproducible
      comparisons, adequate coverage, freshness and a defensible movement. Replay
      missing-supplier, changing-mix and quiet weeks. Withhold unsupported claims.
      Leave the existing protected lot comparison and paid workflows intact.

- [ ] **Launch the approved self-serve repricing.** Offer Mallard Studio at $3/month,
      Parchment Intelligence at $5/month, and both products in one subscription at
      $6/month. Give an eligible owner one five-day free trial on their first
      self-serve paid plan, charge ineligible owners immediately, close annual plans
      to new sales, and keep Parchment API pricing and entitlements
      unchanged. Parchment owns immutable Stripe prices, catalog composition,
      subscription settlement, and prorated Studio / Intelligence / Both transitions;
      coffee-app owns offer presentation, complete checkout intent, account actions,
      conversion telemetry, and truthful bundle lifecycle copy. Preserve historical
      catalog revisions for webhook replay and ship through coordinated backend then
      storefront release gates.

- [ ] **Publish when the evidence warrants it.** Use the [blog strategy](BLOG_STRATEGY.md)
      and existing review path for original, sourced pieces. Reconcile in-flight
      drafts before opening more. No minimum publishing volume or social posting
      requirement. Retain existing reader and subscription commitments.

- [ ] **Close the full public conversion loop.** Connect catalog, analytics,
      Market Index, Market Brief, blog, email, subscription, and checkout with
      coherent CTAs and attribution. Validate sitemap, `llms.txt`, feeds, social
      metadata, structured data, shared URLs, event naming, and post-purchase return
      paths. Use real funnel data to prioritize the next conversion fix instead of
      accumulating generic landing-page work.

- [ ] **Conditional: resume additional Market Brief email delivery work only after
      reviewing the web pilot and confirming demand for delivery.** Preserve existing
      obligations, consent and suppression regardless of the pilot. The public reader,
      edition 002, subscription journey, deterministic email projection, Parchment
      delivery lifecycle, and weekly review-PR workflow are live. First bind email
      deployment identity to the immutable build and verify the packaged artifact
      ([production identity slice](market-brief/production-identity-plan.md)); live
      metadata is currently absent and private deployment diagnosis remains open.
      Then add the remaining
      coffee-app production-success trigger so one deployed immutable edition creates
      or replays one unsent Parchment-owned provider draft. Prove the first production
      canary, including delivered-path verification that no-login unsubscribe and
      provider suppression exclude recipients, keep human approval as the only send
      gate, and measure only provider-confirmed delivery events.

## P1: Build the market knowledge and decision layer

- [ ] **Capture a provenance-aware market corpus after the publication contract is
      accepted.** Add `knowledge_documents` and `knowledge_chunks` for published
      Market Brief editions,
      sections, deep dives, blog posts, curated news, social threads, and macro notes.
      Store source type, controlled topics, normalized entities, time window, URL, and
      trust class. Drafts must never enter the corpus; published content must ingest
      idempotently through a separately accepted Parchment-owned publication contract.

- [ ] **Ship Market Brief knowledge retrieval and evaluation.** Add filtered,
      citation-preserving Parchment knowledge search, coffee-app chat integration, and
      a retrieval evaluation set. Route current numeric/filterable questions to
      structured tools and narrative/history questions to retrieval. Decide exact
      reader access in the owning Parchment plan before implementation. Retire
      structured `origin`, `commercial`, and `processing` catalog prose chunks in a
      separate slice while preserving sensory/profile vector search. This remains
      deferred from the Market Brief MVP.

- [ ] **Build Sourcing Radar after aggregate freshness is proven.** Deliver the
      four mergeable slices in order: canonical Parchment Radar read, Parchment API-owned intent
      contract, coffee-app self-service setup, then personalized dashboard and agent.
      Keep deterministic matching and explainable evidence ahead of notifications or
      autonomous procurement. Plan:
      `notes/implementation-plans/2026-07-18-purveyors-sourcing-radar-index-first-mvp.md`.

- [ ] **Complete canonical coffee identity resolution.** Move grouped canonical
      and similar results into CLI and agent workflows, establish identity review,
      add the scraper resolution pipeline, and expose canonical merged views. Keep
      exact identity, substitutes, and sensory similarity distinct. Program:
      `notes/implementation-plans/2026-05-04-canonical-green-coffee-matching.md`.

- [ ] **Complete proof and transparency contracts.** Measure proof coverage, add
      capability-gated proof filters, review the private proof-passport pilot, finish
      conservative process backgeneration, and promote certification evidence into a
      first-class schema only after coverage is credible. Keep raw evidence private
      by default and avoid verification or compliance claims the data cannot support.

- [ ] **Finish the green coffee grading rollout (ADR-016).** ADR-016 was
      accepted on 2026-10-04; its public contract has shipped (API response and
      filters, `/v1/catalog/grades`, SDK, CLI).
      Done so far: numeric elevation for every supplier (coffee-scraper
      #562/#563 plus a backfill), the grading schema (Parchment #332, migration
      `20261002020000`), the scraper grading extractor (coffee-scraper #564),
      the Parchment catalog response and filters, `/v1/catalog/grades` and
      grading comparison rows (Parchment #333, SDK 0.52.0), grading facets and
      Cherry grading tools (Parchment #334, SDK 0.53.0), and CLI grades and
      grading filters (purveyors-cli #153).
      The catalog's Grade and quality filters shipped in slice 2 of
      `notes/implementation-plans/2026-10-02-catalog-filter-ux-rework.md`.
      Remaining: cup score protocols on coffees (every scored coffee had none
      stated on 2026-10-05, so the protocol choice and cup score sort stay
      hidden until the scraper records them);
      the coffee-app beans pages and `BeanForm` manual-bean write path,
      which still sends `grade` (move elevation-shaped input to the elevation
      fields and other text to `appearance`, per ADR-016 section 7); Purveyor
      Score provenance; Market Index like-for-like value; then `grade` removal,
      only after every writer and reader, including `BeanForm`, has migrated.
      Decision: `notes/decisions/016-green-coffee-grading-and-elevation-schema.md`.

- [ ] **Feat: close grading vocabulary gaps.** The grading extractor reports
      grade tokens that no seeded system covers. As of the 2026-10-02 dry run:
      Peru "Grade 1" (33 lots), India AA/AB (31), Uganda AB/AA (15), Yemen
      "Grade 1" (10), PNG AA (9), Jamaica "Grade 1" (8), Zambia AA (7), and
      smaller counts for Burundi, Malawi, Rwanda, Laos and Haiti. Add real
      national systems only where an issuing body defines the exact designation,
      citing its published specification. India shows why: Coffee Board of India
      Cherry schedules define AB, while AA appears in other named classifications
      (for example Monsooned Malabar AA), so seed only verified designations such
      as the Cherry AB grades and leave a bare supplier `AA` token unmapped until
      its actual system is established. Decide how to record supplier-only
      conventions without inventing national standards. Ship as an append-only
      `green_grade_designations` migration plus extractor mappings; the audit's
      unmapped-token finding tracks what remains.

## P2: Expand API, commerce, and agent leverage

- [ ] **Complete canonical API and CLI parity.** Keep the shipped price-index CLI
      command and conversion docs aligned; move remaining compatible read-only catalog and intelligence commands to
      Parchment contracts; add the `fields=summary` projection and fail-closed query
      aliases where still needed; generate or vendor a small CLI manifest fragment for
      coffee-app docs. Keep owned inventory, roast, sales, and tasting writes behind
      the member key and matching scopes.

- [ ] **Centralize catalog capability enforcement.** Make public proof, viewer
      visibility, member search leverage, and paid API capabilities resolve from one
      contract across coffee-app and Parchment. Include query/field/rate/key limits,
      process and proof filters, score language, and anonymous teaser behavior.

- [ ] **Ship direct supplier cart handoff and attribution.** Build canonical
      supplier/product/variation handoff identifiers, safe outbound cart or product
      links, attribution events, failure fallback, and supplier-specific adapters
      without turning coffee-app into an order processor. Plan:
      `notes/implementation-plans/2026-07-20-direct-purchasing-cart-handoff.md`.

- [ ] **Advance suppliers from scraped listings toward direct publishing.** Ship
      the Open Coffee Listing Schema validator, mapping preview, evidence-safe errors,
      and docs before direct feeds or supplier accounts. Keep the validator dry-run
      only until governance, provenance, and update authority are explicit.

- [ ] **Harden the scraper and publication SLA.** Resolve Shopify fleet
      rate-limit/backoff and Web Bot Auth work, eliminate production revision drift,
      verify every scheduled run, preserve immutable observations, and make source
      health/freshness visible to every downstream publication. Resolve or replace the
      currently open coffee-scraper PR #370 rather than leaving a conflicted branch as
      an implicit task.

- [ ] **Overhaul Cherry AI as a connected Purveyors experience.** Restore continuous
      live activity and verify streaming timing; make answers useful inline with
      grounded coffee/data references; integrate the conversation, composer, and
      evidence workspace. Preserve confirmed actions, canonical SDK/API ownership,
      pins, historical evidence, and mobile task parity. September 11 intake extends
      the shipped conversation-first and active-scene work; the observed timing
      regression is not yet attributed to the thin BFF. Plan:
      [Cherry AI overhaul](implementation-plans/2026-09-11-cherry-agent-overhaul.md).

## P3: Strengthen Mallard Studio and product quality

- [ ] **Fix verified workflow and refresh defects.** Reproduce and resolve stale
      post-save data, route-transition chart sizing, profit refresh, and any exposed
      internal reference fields. Add focused regression coverage before carrying an
      old DEVLOG report forward as a bug.

- [ ] **Complete the roast-data and chart coherence pass.** Correct Artisan
      fan/heat scaling and imports; surface turning point, first crack, drop,
      development percentage, weight loss, ambient and charge context; improve mobile
      chart controls; and build comparison only after the shared roast model is
      coherent. Prefer one cross-surface model over individual chart patches.

- [ ] **Improve inventory, profit, tasting, and sharing around decisions.** Track
      remaining purchased quantity, reduce catalog/inventory duplication, connect
      sales to actual roasts, preserve paragraph formatting, add brew method where it
      still adds value, and design one reusable shareable roast package rather than
      separate overlapping share features.

- [ ] **Pay down measured performance and quality debt.** Rebaseline Core Web
      Vitals, catalog loading, skeleton behavior, lint scope, explicit `any` hotspots,
      missing indexes, and E2E reliability against current main. Keep only verified
      findings, then attack the highest user or delivery cost first.

## Later, conditional bets

- [ ] **Market and portfolio expansion:** supplier/origin comparison, resilience
      and concentration risk, barbell sourcing, diversification scoring, edge-origin
      watchlists, and risk-adjusted economics. Advance only when Radar and the market
      corpus provide reliable inputs.
- [ ] **Transaction and network bets:** lot sharing, group buying, Coffee Intent
      Exchange, and supplier-side accounts. Advance only after cart handoff,
      attribution, identity, and listing-governance primitives prove demand.
- [ ] **Roasting expansion:** Ghost Roast, deeper roast analytics, hardware or
      roast-machine integrations, and dataset licensing. Advance only when they
      strengthen Intelligence or Studio retention rather than recreate a generic
      roasting suite.
- [ ] **Community and open-source distribution:** public project links,
      integrations, embeddable outputs, and automation templates. Tie each effort to a
      measurable distribution path before implementation.

## Reconciliation record

This 2026-07-21 pass audited:

- coffee-app: the prior DEVLOG, Product Vision, current ADRs, active
  implementation plans, July 20 workspace migration, Market Wire package,
  Sourcing Radar, direct purchasing, blog queue/source map, API strategy/tiering,
  code TODOs, and open GitHub PRs;
- coffee-scraper: README/SUPPLIERS, decisions, active plans, Market Index recovery,
  source-health and Shopify work, code TODOs, and open GitHub PRs;
- parchment-api: PADRs, active plans, deployed route and migration ownership, and
  open GitHub work;
- purveyors-cli: ADRs, active plans, manifest/docs, release state, code TODOs, and
  open GitHub work; and
- OpenClaw workspace: `brain/tasks.md`, Purveyors project/idea/moonshot notes,
  daily memory references, and the July 20 migration pointers.

Deduplication rules applied:

- completed PR history, old PR audits, archived plans, and acceptance-test
  checklists were not copied as active work;
- overlapping old DEVLOG items were combined into product outcomes;
- migrated workspace notes remain pointers only and cannot own Purveyors work;
- unclear references without a verified problem or strategic fit were dropped;
- GitHub PR state was checked on 2026-07-21 so merged work was not re-added as a
  feature request.
