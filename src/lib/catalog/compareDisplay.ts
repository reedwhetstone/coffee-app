import type { ComparisonRow } from '$lib/catalog/compareTypes';
import { PROCESSING_LEVEL_LABELS, formatFermentationType } from '$lib/catalog/processingFacts';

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
