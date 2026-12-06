# ADR-020: Ownership of the genUI component catalog contract

**Status:** Proposed

**Date:** 2026-12-06

## Context

Cherry's generative UI lets the model compose canvas views from a typed component catalog
(`src/lib/genui/catalog.ts`): layout and interaction primitives plus the existing coffee blocks.
Coffee-app validates and renders trees; Parchment owns the model-facing half (the prompt index
line and the `present_ui` and `describe_components` tools, Parchment PR #370).

Both sides must agree on one contract: component names, prop schemas, limits (depth, node count),
and the shared-state shape. Parchment already owns shared behavior and the SDK is how coffee-app
consumes it (ADR-002, ADR-007). Today the registry lives in coffee-app and Parchment's tools
duplicate a description of it, so the two can drift: Parchment could advertise a component the
renderer cannot draw, or reject props the renderer accepts.

## Options

1. **Keep the registry in coffee-app** and have Parchment fetch `GET /api/genui/catalog`.
   Parchment would depend on a browser app at request time; an app outage degrades the model's
   tools. Violates the direction of dependency in ADR-007.
2. **Move the schema registry to Parchment, publish it through `@purveyors/sdk`**, and have
   coffee-app import the schema and keep only the renderer map. One owner, versioned with the
   SDK, usable by the CLI and other clients that render or validate trees.
3. **Keep two copies with a contract test.** Cheapest now, but a test across repos only catches
   drift after one side has already shipped.

## Decision (recommended)

Choose option 2 as the destination, sequenced so nothing is refactored across repos in this PR:

- **Now (PR #691 + Parchment #370, merged together):** coffee-app keeps the registry as the single
  implementation. Parchment's tools are generated from, or contract-tested against, the same
  catalog snapshot so the pair cannot ship out of step.
- **Next:** extract the zod schemas, limits, `sanitizeTree`, and the state coercion rules into
  Parchment, export them through the SDK, and reduce coffee-app's `catalog.ts` to a renderer
  registry keyed by component name. Coffee-app's renderer must treat any name it cannot draw as
  the quiet fallback, so SDK upgrades never break the canvas.
- Renderer ownership, brand tokens, and block embedding stay in coffee-app; they are
  presentation, not shared behavior.
- `GET /api/genui/catalog` remains a first-party convenience until the SDK export replaces it.

## Consequences

- One versioned contract; the model, the canvas, and any future client validate the same trees.
- Extraction needs an SDK release and a coordinated coffee-app bump, which is why it is a
  follow-up and not part of this slice.
- Until the extraction, #691 and Parchment #370 must merge as a pair; merging either alone leaves
  the catalog contract half-owned.
