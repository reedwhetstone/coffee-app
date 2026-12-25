import type { CatalogComparison, ComparisonRow } from '$lib/catalog/compareTypes';
import { PROCESSING_LEVEL_LABELS, formatFermentationType } from '$lib/catalog/processingFacts';

/** The comparison does not say whether a listing names no flavor or is still unread. */
export const NO_FLAVOR_NOTES = 'No flavor notes';

/**
 * Asks Parchment for the flavor notes row. The pinned SDK does not type the
 * parameter yet; it sends every parameter it is given.
 */
export const COMPARE_FLAVOR_QUERY = { include: 'flavor' } as const;

/** The comparison without Parchment's older tasting rows, which hold model-written tags and scores. */
export function withoutTastingScores(comparison: CatalogComparison): CatalogComparison {
	return { ...comparison, rows: comparison.rows.filter((row) => !row.key.startsWith('taste_')) };
}

/** Parchment's row name, except where it still uses an internal term. */
export function comparisonRowLabel(row: Pick<ComparisonRow, 'key' | 'label'>): string {
	return row.key === 'disclosure' ? 'Processing listed' : row.label;
}

/** A text value in the words the rest of the site uses for the same fact. */
export function comparisonText(row: Pick<ComparisonRow, 'key'>, value: string): string {
	if (row.key === 'disclosure') return PROCESSING_LEVEL_LABELS[value] ?? value;
	if (row.key === 'fermentation') return formatFermentationType(value);
	return value;
}
