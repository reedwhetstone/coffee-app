/**
 * MOCKUP ONLY (ADR-021 design review). Serves real catalog rows from a private file outside
 * the repository, named by FLAVOR_MOCK_ROWS: member-only supplier text must not be committed.
 */
import { readFileSync } from 'node:fs';
import { FLAVOR_NOTE_BY_CODE } from '../../src/lib/catalog/flavorNotes';

type Row = Record<string, unknown> & { id: number };
const file = process.env.FLAVOR_MOCK_ROWS;
export const mockRows: Row[] | null = file ? JSON.parse(readFileSync(file, 'utf8')) : null;
const before = process.env.FLAVOR_MOCK_STATE === 'before';

/** Parchment's PUBLIC_CATALOG_FIELDS, plus the notes. The supplier's words are member fields. */
const PUBLIC_FIELDS = new Set(
	'id name source continent country region processing decaffeinated cultivar_detail type grade price_per_lb price_tiers arrival_date stocked_date stocked ai_tasting_notes ai_description link wholesale flavor_notes'.split(
		' '
	)
);

export function rowsFor(member: boolean): Row[] {
	return (mockRows ?? []).map((row) =>
		member
			? row
			: (Object.fromEntries(Object.entries(row).filter(([key]) => PUBLIC_FIELDS.has(key))) as Row)
	);
}

export function mockComparison(ids: number[], quantityLbs: number) {
	const lots = ids.map((id) => mockRows!.find((row) => row.id === id)!);
	const price = (row: Row) =>
		(row.price_tiers as { min_lbs: number; price: number }[] | null)
			?.filter((tier) => tier.min_lbs <= quantityLbs)
			.at(-1)?.price ?? Number(row.price_per_lb);
	const prices = lots.map(price);
	const best = lots.filter((_, i) => prices[i] === Math.min(...prices)).map((row) => row.id);
	const row = (key: string, group: string, label: string, value: (row: Row) => unknown) => {
		const values = lots.map((lot) => value(lot) ?? null);
		const present = values.filter((entry) => entry !== null);
		const relation =
			present.length < values.length
				? 'partial'
				: new Set(present).size === 1
					? 'same'
					: 'different';
		return { key, group, label, values, relation, bestLotIds: [] as number[] };
	};
	type Tag = { tag?: string; score?: number };
	const taste = (key: string) => (lot: Row) => {
		const note = (lot.ai_tasting_notes as Record<string, Tag> | null)?.[key];
		return note?.tag ? `${note.tag} (${note.score}/5)` : null;
	};
	return {
		quantityLbs,
		bestPriceLotIds: best,
		missingIds: [],
		lots: lots.map((lot) => ({
			id: lot.id,
			name: lot.name,
			source: lot.source,
			link: lot.link,
			stocked: true,
			wholesale: lot.wholesale,
			price: {}
		})),
		rows: [
			{
				...row('price_at_quantity', 'Price', `Price at ${quantityLbs} lb`, price),
				bestLotIds: best
			},
			row('country', 'Origin', 'Country', (lot) => lot.country),
			row('region', 'Origin', 'Region', (lot) => lot.region),
			row('process', 'Process', 'Process', (lot) => lot.processing_base_method ?? lot.processing),
			...(before
				? [
						row('taste_fragrance_aroma', 'Taste', 'Aroma', taste('fragrance_aroma')),
						row('taste_flavor', 'Taste', 'Flavor', taste('flavor')),
						row('taste_acidity', 'Taste', 'Acidity', taste('acidity')),
						row('taste_body', 'Taste', 'Body', taste('body')),
						row('taste_sweetness', 'Taste', 'Sweetness', taste('sweetness'))
					]
				: [
						row('flavor_notes', 'Taste', 'Flavor notes', (lot) => {
							const codes = (lot.flavor_notes ?? []) as string[];
							return codes.length
								? codes.map((code) => FLAVOR_NOTE_BY_CODE.get(code)!.label).join(', ')
								: null;
						})
					]),
			row(
				'purveyor_score',
				'Listing',
				'Purveyor Score (listing completeness)',
				(lot) => lot.purveyor_score
			)
		]
	};
}

const note = (tag: string, color: string, score: number) => ({ tag, color, score });

export function mockInventory(base: Record<string, unknown>) {
	const row = (id: number) => mockRows!.find((entry) => entry.id === id)!;
	return [
		{
			...base,
			id: 81001,
			rank: 8,
			coffee_catalog: row(14750),
			cupping_notes: {
				body: note('Light, tea-like', '#8B4513', 2),
				flavor: note('Blueberry jam', '#9C4356', 5),
				acidity: note('Bright, orange', '#D9A05B', 4),
				sweetness: note('Honey', '#DEB887', 4),
				fragrance_aroma: note('Berry, floral', '#DDA0DD', 4),
				brew_method: 'pour_over'
			}
		},
		{ ...base, id: 81002, rank: null, cupping_notes: null, coffee_catalog: row(13543) }
	];
}
