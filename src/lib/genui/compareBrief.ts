import { sanitizeTree } from './catalog';
import type { UINode } from './catalog';
import type { CatalogComparison, ComparisonRow } from '$lib/catalog/compareTypes';
import { NO_FLAVOR_NOTES, comparisonRowLabel, comparisonText } from '$lib/catalog/compareDisplay';
import { formatSourceName } from '$lib/utils/formatters';
import type { UITreeBlock } from '$lib/types/genui';

/** Coffees a canvas brief puts side by side; Parchment's own limit still applies on top. */
export const COMPARE_BRIEF_MAX_LOTS = 4;

const PRICE_KEYS = new Set(['price_at_quantity', 'smallest_tier_price']);
const EMPTY = 'Not stated';

export interface CompareBriefOptions {
	/**
	 * Unit the price rows are quoted in. Parchment's comparison quotes prices per pound and the
	 * app has no unit preference to read, so this is the one place a different unit is supplied.
	 */
	priceUnit?: string;
}

function formatValue(row: ComparisonRow, value: string | number | boolean | null, unit: string) {
	if (value === null || value === undefined) {
		return row.key === 'flavor_notes' ? NO_FLAVOR_NOTES : EMPTY;
	}
	if (typeof value === 'number') {
		if (PRICE_KEYS.has(row.key)) return `$${value.toFixed(2)}/${unit}`;
		if (row.key === 'vs_origin_median') return `${value > 0 ? '+' : ''}${value.toFixed(1)}%`;
		return String(value);
	}
	if (typeof value === 'boolean') return value ? 'Yes' : 'No';
	return row.key === 'source' ? formatSourceName(value) : comparisonText(row, value);
}

/**
 * Sourcing brief for 2 to 4 catalog coffees: a side-by-side table of the comparison Parchment
 * returned, a shortlist checklist, and decision notes. Every fact comes from the comparison
 * rows; nothing is looked up or filled in here. The checklist and notes live in shared block
 * state, so Cherry reads the shortlist and the buyer's notes on its next turn.
 */
export function buildCompareBrief(
	comparison: CatalogComparison,
	options: CompareBriefOptions = {}
): UITreeBlock | null {
	const unit = options.priceUnit ?? 'lb';
	const lots = comparison.lots.slice(0, COMPARE_BRIEF_MAX_LOTS);
	if (lots.length < 2) return null;

	const columns: Array<{ key: string; label: string; align?: 'left' | 'right' }> = [
		{ key: 'fact', label: 'Fact' },
		...lots.map((lot) => ({ key: `lot${lot.id}`, label: lot.name.slice(0, 60) }))
	];
	const rows = comparison.rows.map((row) => {
		const record: Record<string, string> = { fact: comparisonRowLabel(row) };
		lots.forEach((lot) => {
			const source = comparison.lots.findIndex((candidate) => candidate.id === lot.id);
			record[`lot${lot.id}`] = formatValue(row, row.values[source] ?? null, unit);
		});
		return record;
	});

	const lowest = lots.filter((lot) => comparison.bestPriceLotIds.includes(lot.id));
	const children: UINode[] = [
		{
			type: 'text',
			props: {
				variant: 'caption',
				text: `Prices quoted at ${comparison.quantityLbs} ${unit}. Facts come from supplier listings.`
			}
		},
		{ type: 'table', id: 'compare-table', props: { columns, rows } }
	];
	if (lowest.length > 0) {
		children.push({
			type: 'callout',
			props: {
				tone: 'success',
				text: `Lowest price at ${comparison.quantityLbs} ${unit}: ${lowest.map((l) => l.name).join(', ')}.`
			}
		});
	}
	children.push(
		{
			type: 'checklist',
			id: 'shortlist',
			props: {
				title: 'Shortlist',
				items: lots.map((lot) => ({
					id: `lot-${lot.id}`,
					label: lot.name.slice(0, 120),
					...(lot.source ? { detail: formatSourceName(lot.source) } : {})
				}))
			}
		},
		{
			type: 'text-field',
			id: 'decision-notes',
			props: {
				label: 'Decision notes',
				placeholder: 'Why one lot wins, what to confirm with the supplier',
				multiline: true
			}
		}
	);

	const { root } = sanitizeTree({
		type: 'stack',
		id: 'compare-root',
		props: { gap: 'md' },
		children
	});
	if (!root) return null;
	return {
		type: 'ui-tree',
		version: 1,
		data: { title: `Sourcing brief: ${lots.length} coffees`, root }
	};
}
