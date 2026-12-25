import type { CatalogFacetCount } from '$lib/catalog/filterOptions';

/**
 * Reads the `process` counts of a facets response (`include=process`), which the pinned SDK does
 * not type yet. Parchment counts each half without its own selection. A half that is missing
 * stays absent, which the controls read as "counts unknown".
 */
export function readProcessFacets(response: unknown): {
	fermentation_times?: CatalogFacetCount[];
	/** One entry per choice of the control: `any`, each ingredient, `none`. */
	added_ingredients?: CatalogFacetCount[];
} {
	const process = (response as { process?: Record<string, unknown> | null } | null)?.process;
	const added = process?.added_ingredients as Record<string, unknown> | null | undefined;
	const times = readCounts(process?.fermentation_times);
	const ingredients = readCounts(added?.ingredients);
	return {
		...(times ? { fermentation_times: times } : {}),
		...(ingredients && typeof added?.any === 'number' && typeof added.none === 'number'
			? {
					added_ingredients: [
						{ value: 'any', count: added.any },
						...ingredients,
						{ value: 'none', count: added.none }
					]
				}
			: {})
	};
}

function readCounts(value: unknown): CatalogFacetCount[] | null {
	if (!Array.isArray(value)) return null;
	return value
		.filter(
			(entry): entry is CatalogFacetCount =>
				typeof entry?.value === 'string' && typeof entry.count === 'number'
		)
		.map(({ value, count }) => ({ value, count }));
}
