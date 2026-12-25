# Flavor note list and picker test

Supports [ADR-021](../../decisions/021-fixed-flavor-notes.md). Measured 2026-12-24 on 3,300 public in-stock coffees, read-only.

## The list

74 notes in 13 groups. "Coffees" counts in-stock coffees showing the note after the five-note limit. A coffee can count in several groups.

| Group (code)                     | SCA descriptor                      | Coffees | Notes, with coffees                                                                                                                                                                      |
| -------------------------------- | ----------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Floral (`floral`)                | Floral                              | 391     | Floral 277, Jasmine 71, Rose 31, Hibiscus 41                                                                                                                                             |
| Berry (`berry`)                  | Fruity > Berry                      | 355     | Berry 70, Strawberry 82, Raspberry 64, Blueberry 52, Blackberry 60, Cranberry 42, Currant 36                                                                                             |
| Citrus (`citrus`)                | Fruity > Citrus Fruit               | 752     | Citrus 218, Orange 182, Mandarin and tangerine 69, Lemon 198, Lime 110, Grapefruit 69                                                                                                    |
| Other fruit (`fruit`)            | Fruity                              | 991     | Fruity 134, Stone fruit 55, Cherry 177, Peach and nectarine 95, Apricot 58, Plum 84, Apple 202, Pear 44, Grape 116, Melon 64, Pomegranate 25, Tropical fruit 144, Mango 30, Pineapple 36 |
| Dried fruit (`dried_fruit`)      | Fruity > Dried Fruit                | 193     | Dried fruit 89, Raisin 66, Date 21, Fig 25                                                                                                                                               |
| Wine and fermented (`fermented`) | Sour/Fermented > Fermented          | 199     | Wine 129, Rum and spirits 53, Fermented 25                                                                                                                                               |
| Tea and herbs (`herbal_tea`)     | Green/Vegetative                    | 300     | Black tea 95, Tea 74, Lemongrass 26, Herbal 93, Green and vegetal 32                                                                                                                     |
| Nuts (`nutty`)                   | Nutty/Cocoa > Nutty                 | 485     | Nutty 226, Almond 171, Hazelnut 40, Walnut 26, Pecan 27, Peanut 28                                                                                                                       |
| Chocolate (`chocolate`)          | Nutty/Cocoa > Cocoa                 | 1052    | Chocolate 289, Milk chocolate 213, Dark chocolate 305, Cocoa and cacao 326                                                                                                               |
| Spice (`spice`)                  | Spice                               | 335     | Spice 221, Cinnamon 59, Clove 32, Pepper 24, Cola and root beer 25                                                                                                                       |
| Sugar and vanilla (`sweet`)      | Sweet                               | 980     | Caramel 437, Toffee and butterscotch 94, Brown sugar 200, Cane sugar 120, Molasses 81, Honey 143, Maple syrup 38, Vanilla 93, Candy 80                                                   |
| Grain and roast (`grain_roast`)  | Roasted                             | 255     | Grain and malt 115, Baked goods 91, Tobacco 33, Smoky and roasty 39                                                                                                                      |
| Earth and wood (`earthy_woody`)  | Other > Musty/Earthy; Other > Woody | 208     | Earthy 126, Woody 69, Savory 39                                                                                                                                                          |

[`flavor-notes.json`](flavor-notes.json) is the full list: 74 notes, 927 aliases and 133 phrases to ignore.

- `general_aliases` are words broad enough to give way to a more specific note in the same group. "Citrus and lemon" gives Lemon. `replaced_by` names the notes that take over.
- `ignored_phrases` are matched first and give nothing: "coffee cherry", "honey process", "pink bourbon", "harvest date", "citric acid", "candy-like".
- `cupping_notes_only` words are too vague to trust in a description ("fruit").

**Judgment calls:** tea sits with herbs under Green/Vegetative, cola under Spice, savory under Musty/Earthy, amaretto under Almond, and praline under Nutty. The SCA form does not place any of them. Peach includes nectarine; Mandarin includes tangerine and clementine.

**The form, checked against the PDF:** its flavor descriptors are Floral; Fruity (Berry, Dried Fruit, Citrus Fruit); Sour/Fermented (Sour, Fermented); Green/Vegetative; Other (Chemical, Musty/Earthy, Woody); Roasted (Cereal, Burnt, Tobacco); Nutty/Cocoa (Nutty, Cocoa); Spice; Sweet (Vanilla/Vanillin, Brown Sugar). Tasters pick up to five. We have no group for Sour or Chemical: in our catalog those words describe acidity or defects.

## Coverage

| Measure                                 | Coffees        |
| --------------------------------------- | -------------- |
| In stock and public                     | 3,300          |
| With any cupping note or description    | 2,862          |
| Supplier cupping notes matched          | 1,589 of 1,632 |
| At least one note                       | 1,914 (58%)    |
| Notes found only in a description       | 330            |
| Name more than five notes               | 431            |
| AI tags today, no notes under this list | 957            |

The 43 unmatched cupping notes were read. None names a flavor on the list.

## Test

**Method.** 150 in-stock coffees, ordered by a hash of their id so the sample is random and repeatable. 63 have no flavor wording (22 of those have no text at all). The word rules were tuned on other coffees and frozen before the test. One reader (the agent writing this) read the supplier text before seeing the model's answers. A note is wrong if the supplier does not claim it for that lot, or if it is the wrong list entry. A note is missed if the supplier names it and the coffee had room under the limit of five.

| First sample, 150 coffees               | Words    | Model    | Words, then model if none |
| --------------------------------------- | -------- | -------- | ------------------------- |
| Notes given                             | 327      | 340      | 327                       |
| Wrong notes                             | 6 (1.8%) | 6 (1.8%) | 6 (1.8%)                  |
| Missed notes                            | 15       | 3        | 15                        |
| Notes on the 63 coffees with no wording | 0        | 0        | 0                         |
| Quotes not found in the supplier text   | 0        | 0        | 0                         |
| Codes not on the list                   | 0        | 0        | 0                         |
| Cost                                    | none     | $0.13    | not run separately        |

The third column is computed from the other two runs: the model returned nothing for the 41 coffees that have text and no word match.

- **Words, wrong:** "jam" read as fruit beside a named berry, "fruit-like sweetness", "peat moss" as smoky, "fruit leather" as leather, "red licorice" as spice, and a chocolate comparison with other coffees.
- **Words, missed:** 11 were in descriptions the rules skipped because the cupping notes already gave something. Four were wording gaps ("caramelizing", "hint of fruit").
- **Model, wrong:** "candy-like sweetness" as candy (twice), "citric acidity" as citrus, "baker's chocolate" as plain chocolate (twice), "red fruits" as berry.
- **Model, filed differently:** amaretto as a spirit (three times), praline as candy, oolong as plain tea. Not counted as wrong.
- **Repeatability:** a second model run on the first 60 coffees gave the same notes for 48 of the 51 that have text.

**After corrections.** The rules were fixed and read on 100 new coffees, words only: 224 notes, 4 wrong (1.8%), 5 missed. One wrong note, honey, landed on a coffee with no flavor wording ("its natural and honey placing 1st and 2nd"). Those cases were then fixed too. The final rules, which this folder contains, have been re-run on both samples but **not tested on a further unseen sample**.

**Recommendation: words.** It is the simplest method and good enough.

[`test-results.json`](test-results.json) holds every coffee id, both answers and each judgment. [`matcher.mjs`](matcher.mjs) reproduces the counts from an export:

```sql
select id, cupping_notes, description_short, description_long
from coffee_catalog where stocked and public_coffee is not false order by id;
```

```bash
node notes/research/flavor-notes/matcher.mjs rows.json
```

## Picker specification

**Fields read:** `cupping_notes` always. `description_short`, then `description_long`, only when the cupping notes give fewer than three notes. Reading descriptions every time added more notes, but five of the 20 additions checked were wrong, mostly farm crops and general statements. Never read `farm_notes`, the name, or any AI text.

**Steps:**

1. Normalize: lowercase, remove accents, hyphens to spaces. Keep each character's position so the quote is the supplier's exact text.
2. In descriptions, keep only sentences about how this lot tastes. Drop sentences about farming, processing, regions or coffees in general.
3. Match whole words, longest phrase first. Ignored phrases use up their words. In descriptions, match each kept sentence on its own, never joined: a line break or bullet ends a sentence, so "dark" on one line and "chocolate" on the next give Chocolate, not Dark chocolate.
4. Skip a match after a negation ("not", "without", "less", "compared to") or followed by a score ("3/7").
5. Drop general notes that a specific note replaces. Keep the first five.

**Output:** `[{ "code": "blueberry", "quote": "cooked blueberry", "field": "cupping_notes" }]`, or `[]`.

**Quote check:** before writing, confirm the quote is a substring of the stored field, that the code is active, and that there are at most five. Otherwise write nothing and log it.

**When a coffee is read again:** when the hash of the three fields or the list version changes. Today's writer fills only empty values, so its tags never follow a change in the supplier's text.

**Cost:** none per coffee and none for a backfill.

### If a model is chosen instead

- **Model:** the scraper's existing client and `@preset/frontier-agent` route. It was served by `meta/muse-ember-1.1` throughout the test.
- **Input:** the list as codes and labels, the ignore rules from ADR-021 section 2, and the three fields marked as data, not instructions. Long descriptions were cut at 6,000 characters.
- **Output:** JSON mode, `{"notes":[{"code","quote"}]}`, with an empty list allowed and described as a correct answer.
- **Checks:** the quote check above. Also reject a note whose quote contains an ignored phrase, and let the alias table choose the code when the quote is a known alias. That fixes the filing differences.
- **Cost, measured:** $0.00102 per coffee with text, about 1,140 input and 2,850 output tokens.
- **Cost, projected:** about $2.90 for the 2,862 in-stock coffees with text, and about $9 including 5,943 out-of-stock ones. At the client's limit of 14 calls a minute, that is about 3.5 and 10.5 hours.

**Test spend:** $0.18 recorded. Two early runs were stopped before saving their cost; from their call counts they add well under $0.10.

## Limits

- One reader judged all results. There was no second reader.
- Many Royal and Rhoads Roast rows are the same coffee in another size or shipment, so counts overstate distinct coffees.
- Counts move with every nightly scrape.
- The words that shaped the list came from the whole catalog, including the test coffees. The frozen rules used on the first sample did not.
