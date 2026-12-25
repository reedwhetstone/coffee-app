# ADR-021: Flavor notes come from a fixed list and the supplier's words

**Status:** Proposed. Reed set the direction on 2026-12-24 (#filtering): replace free-form AI tags with notes chosen from a fixed standard list. The specifics below need his acceptance.

**Date:** 2026-12-24

## What Reed has chosen

**Chosen, 2026-12-25 (#filtering), on the coffee detail mockups:** "I like option b more, especially the quote is kinda nice." Option B shows the notes as chips, grouped by family, above the supplier's own sentence in quotation marks with the matched words in bold.

**Told, no objection.** These are working defaults, not approvals:

- Word matching instead of a model.
- 957 in-stock coffees that show AI tags today show no notes.
- The flavor filter is for members.
- Choosing several flavors matches any of them, across notes and groups.
- Everyone sees the notes; only members see the supplier's sentence.
- Five color families for the notes.
- The radar stays for users' own cupping scores, and published Market Briefs stay as they are.

## Context

Each coffee can carry `ai_tasting_notes`: five attributes (aroma, flavor, acidity, body, sweetness), each with a free-text tag, a 1 to 5 score and a color, written by a model. The prompt asks for tags that are "creative and unique" and says to infer, or answer "balanced", when unsure.

Production, read-only, 2026-12-24, 3,300 public in-stock coffees:

- 2,871 coffees have tags. They use **1,703 different flavor tags**, so the tags cannot be a filter.
- 418 coffees carry the placeholder flavor tag "balanced".
- **957 coffees with tags have no flavor wording we can find in the supplier's text.** 767 of them are Royal Coffee lots whose pages describe a region or a mill. The site shows them a radar chart anyway.
- The scores look like cupping scores. No one cupped the coffee.

The words suppliers use are few. The list in this record covers 1,589 of the 1,632 coffees that have supplier cupping notes (97%). The other 43 name no flavor ("smooth, full body", "Coming Soon").

## Decision

### 1. A fixed list with two levels

**74 notes in 13 groups.** The list, with codes, labels, aliases and coffee counts, is [`flavor-notes.json`](../research/flavor-notes/flavor-notes.json); a readable version is in the [list and test report](../research/flavor-notes/2026-12-24-flavor-note-list-and-test.md).

- **Groups** follow the descriptors on the Specialty Coffee Association's Descriptive Assessment form (SCA Standard 103-2024). Where the form splits a descriptor, we use the split: Fruity gives Berry, Citrus, Dried fruit and Other fruit; Nutty/Cocoa gives Nuts and Chocolate. The labels are ours.
- **Notes** come from the words suppliers in our catalog use. Every note has one group and appears on at least 21 in-stock coffees. Rarer words map to the group's general note: lavender counts as Floral, bergamot as Citrus.
- The Coffee Taster's Flavor Wheel was not used. It is licensed CC BY-NC-ND 4.0, which rules out commercial use and adaptation.

### 2. How a note gets on a coffee

- Every note is backed by words copied from that supplier's listing.
- At most five notes per coffee, chosen in the order the supplier gives them, cupping notes first; when a specific note replaces a general one, it takes the general note's place in that order, so the flavor family is not lost at the limit.
- A flavor the supplier says is absent is never shown. The scraper's rules (coffee-scraper #703) replace the reference matcher in `notes/research/flavor-notes/` on this point and on the limit.
- No flavor wording means no notes.
- No scores and no colors chosen by a model.
- These are never notes: body, acidity and sweetness words; coffee cherries; honey, wine or fruit as a process or variety name; farm crops; score tables; statements about a region or about coffees in general; flavors the supplier says are absent.

### 3. Method: word matching, no model

On 150 randomly chosen coffees, matching the supplier's words against the list was as precise as a model restricted to the same list (both 98%). Neither put a note on any of the 63 coffees with no flavor wording. Matching is free, gives the same answer every time, and its quote is always exact. The model found more notes that sat in long descriptions. Correcting the rules closed most of that gap: on 100 more coffees, 4 of 224 notes were wrong and 5 were missed.

This differs from Reed's phrase "a decision model". It keeps what he asked for, a constrained standard, without the model. If he prefers a model, the prompt, checks and cost are in the report, and nothing else in this record changes.

### 4. Data shape

Parchment owns the list, as it owns the variety and drying lists (ADR-018).

| Table                 | Columns                                                                            |
| --------------------- | ---------------------------------------------------------------------------------- |
| `flavor_groups`       | `code`, `label`, `sca_descriptor` (internal), `sort_order`, `active`               |
| `flavor_notes`        | `code`, `label`, `group_code`, `replaced_by text[]`, `sort_order`, `active`        |
| `flavor_note_aliases` | `alias` (key), `code` (null means "ignore this phrase"), `general`, `cupping_only` |

Rows are never deleted, codes never change, and an alias has one target. New notes and aliases are reviewed migrations.

**Do not put these aliases in `taxonomy_aliases`.** The deployed scraper rejects the whole alias read if it meets a taxonomy name it does not know, which would stop variety, species and drying codes. The co-op list (parchment-api #379) avoids that table for the same reason and creates its own tables, so the two changes do not overlap. Both add their own text normalizer; they differ on punctuation and should stay separate.

On `coffee_catalog`:

- `flavor_notes text[]`. **Null means not read yet; an empty array means read, and the supplier names no flavor.** A constraint limits it to five, and a trigger rejects unknown codes.

In a service-only table, `coffee_catalog_flavor_evidence`:

- `coffee_id`, `evidence` (`[{ code, quote, field }]`), `source_hash`, `list_version`.

Option B also needs the supplier's whole sentence, not only the matched words in `quote`. The Parchment step defines how that sentence is stored and returned, under the same access rule.

The quotes stay out of the public row because cupping notes and long descriptions are member fields today. The API returns a quote only to callers who may read the field it came from.

### 5. Access (ADR-005)

- **Reading notes on a card or coffee page:** everyone, as with the tags today.
- **Filtering by group or note, and the counts:** Member and Admin sessions, and API keys of every plan with `catalog:read`, under the existing `canUseProcessFacets` check. Visitors and free accounts see the control locked. This is ADR-005's default for a new filter.
- **Quotes:** follow the access of the field they quote.

Opening the 13 groups to free accounts, as price and decaf were opened, would be an ADR-005 amendment. It is Reed's choice.

### 6. Filter meaning

`flavorNote` and `flavorGroup` are new, repeatable parameters. All chosen notes and groups are any-of together: Berry plus Lemon returns coffees with either. The flavor choice combines with other filters by AND. A group matches any of its notes. An unknown code is an error. The existing `flavorKeywords` text search is unchanged.

### 7. Users' own cupping stays

The radar chart remains for scores users enter themselves. The AI overlay and "Start from AI Assessment" go. Published Market Briefs stay as they are. Reed has been told this plan and has not replied to it.

## Alternatives considered

- **Keep free-form tags with a stricter prompt.** Still an open vocabulary, so still not a filter.
- **A model restricted to the list.** Same precision, better recall in long text, about $0.001 per coffee, answers can vary, and it needs a quote check. Kept as the fallback.
- **Words first, then the model for coffees with no match.** On the test it called the model for 41 coffees and added nothing.
- **Groups only.** Buyers search for blueberry or jasmine, not only for Berry or Floral.
- **Store every matched note.** 431 coffees name more than five, and 18% of matched notes fall beyond the fifth. Five was offered to Reed and keeps what is shown equal to what is filtered. The cost is that a filter on Lemon misses a coffee whose sixth note is lemon.

## Rollout

The site switches in one release and never shows both systems. The [inventory](../research/flavor-notes/2026-12-24-tasting-notes-inventory.md) lists every place affected.

1. **Mockups**, approved by Reed: card, coffee detail, comparison, cupping page, empty states.
2. **Parchment, additive:** tables, seed, column, evidence, vocabulary endpoint, `flavor_notes` in responses, filters and facets, opt-in comparison row, SDK release. Old field unchanged.
3. **Scraper:** port the matcher, write notes on every scrape, backfill, and report flavor words the list does not know. Old writer keeps running.
4. **coffee-app switch:** every display moves in one PR. It merges only when no public in-stock coffee has a null `flavor_notes`.
5. **Parchment chat:** Cherry's tasting tool answers from the notes. Deploy straight after step 4.
6. **purveyors-cli:** note filters and output, then the generated CLI reference in coffee-app.
7. **coffee-app filter:** the flavor control in the filter panel.
8. **Scraper stops writing AI tags:** remove the prompt, writer, backfill and audit check; stop feeding tags to similarity vectors.
9. **Parchment retires the old field:** Purveyor Score reads the new column, comparison drops the five taste rows, and `ai_tasting_notes` is removed after a published deprecation period.

Rolling back step 4 is a revert, because the old field is still written until step 8.

## Consequences

- 1,914 in-stock coffees (58%) show notes. 1,386 show none, including 957 that show invented tags today. Royal goes from 1,012 coffees with tags to 245 with notes. That is honest, and it is a visible loss.
- Buyers can filter by 13 groups or 74 notes.
- Word matching understands only the words it knows. Step 3's report of unknown words is how the list stays current.
- API clients that read `ai_tasting_notes` must move before step 9.

## SCA consent and credit

The standard's notice permits reproduction "partially or completely, with the consent of and attribution to the SCA". This record maps to the descriptors and does not reproduce the form. Before any customer-facing page uses SCA's name, or says our groups follow its standard, we need SCA's written consent and an agreed credit line. Until then, show our group labels without mentioning SCA, and leave `sca_descriptor` out of public API responses.
