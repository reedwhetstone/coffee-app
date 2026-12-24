import type {
	CatalogGrowerKind,
	CatalogGrowerOptions,
	CatalogGrowerSuggestion
} from '$lib/catalog/filterOptions';
import {
	buildCatalogRequestParams,
	type CatalogGrowerSelection,
	type CatalogUrlState
} from '$lib/catalog/urlState';

/**
 * The combined farm, producer, co-op and mill name filter.
 *
 * Names are the supplier's own strings, not identities: the same name in two
 * countries is two entries, and similar spellings are kept apart.
 */

const KIND_LABELS: Readonly<Record<CatalogGrowerKind, string>> = {
	farm: 'Farm',
	producer: 'Producer',
	'co-op': 'Co-op',
	mill: 'Mill'
};

function isGrowerKind(value: unknown): value is CatalogGrowerKind {
	return typeof value === 'string' && value in KIND_LABELS;
}

function readSuggestion(entry: unknown): CatalogGrowerSuggestion | null {
	if (!entry || typeof entry !== 'object') return null;
	const { name, country, kinds, count } = entry as Record<string, unknown>;
	if (typeof name !== 'string' || name === '' || typeof count !== 'number') return null;
	return {
		name,
		country: typeof country === 'string' ? country : null,
		kinds: Array.isArray(kinds) ? kinds.filter(isGrowerKind) : [],
		count
	};
}

/**
 * Parchment lists a name whose country is not stated as its own entry, but can
 * only select it by name, which finds that name in every country. Such an entry
 * therefore counts the name everywhere, so it says what choosing it returns.
 */
function countNamesInAnyCountry(
	suggestions: readonly CatalogGrowerSuggestion[]
): CatalogGrowerSuggestion[] {
	const everywhere = new Map(
		suggestions
			.filter((entry) => entry.country === null)
			.map((entry) => [entry.name, { count: 0, kinds: new Set<CatalogGrowerKind>() }])
	);
	if (everywhere.size === 0) return [...suggestions];
	// A coffee has one country, so the entries for one name never share a coffee.
	for (const { name, kinds, count } of suggestions) {
		const total = everywhere.get(name);
		if (!total) continue;
		total.count += count;
		for (const kind of kinds) total.kinds.add(kind);
	}
	return suggestions
		.map((entry) => {
			const total = entry.country === null ? everywhere.get(entry.name) : undefined;
			if (!total) return entry;
			const kinds = (Object.keys(KIND_LABELS) as CatalogGrowerKind[]).filter((kind) =>
				total.kinds.has(kind)
			);
			return { ...entry, kinds, count: total.count };
		})
		.sort((a, b) => b.count - a.count);
}

/**
 * The `growers` block of a Parchment facets response, or null when the
 * response has none. Checked here because an API without the block answers
 * with everything else, and the control then has to say so.
 */
export function readGrowerOptions(response: unknown): CatalogGrowerOptions | null {
	const growers = (response as { growers?: unknown } | null | undefined)?.growers;
	if (!growers || typeof growers !== 'object') return null;
	const { suggestions, unnamed_coffee_count: unnamed } = growers as Record<string, unknown>;
	if (!Array.isArray(suggestions) || typeof unnamed !== 'number') return null;
	return {
		suggestions: countNamesInAnyCountry(
			suggestions
				.map(readSuggestion)
				.filter((entry): entry is CatalogGrowerSuggestion => entry !== null)
		),
		unnamedCoffeeCount: unnamed
	};
}

/** The app request for the names under every active filter except the name itself. */
export function growerOptionsRequest(state: Omit<CatalogUrlState, 'pagination'>): string {
	const { grower: _grower, ...filters } = state.filters;
	const params = buildCatalogRequestParams({
		...state,
		filters,
		sortField: null,
		sortDirection: null,
		pagination: { page: 1, limit: 1 }
	});
	params.delete('page');
	params.delete('limit');
	params.set('growers', '1');
	return `/api/catalog/filters?${params.toString()}`;
}

/** Text as the catalog search compares it: case, accents, apostrophes and spacing ignored. */
export function foldGrowerName(text: string): string {
	return text
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/[’‘]/g, "'")
		.replace(/ø/g, 'o')
		.trim()
		.replace(/\s+/g, ' ');
}

export function matchGrowerSuggestions(
	suggestions: readonly CatalogGrowerSuggestion[],
	text: string
): CatalogGrowerSuggestion[] {
	const needle = foldGrowerName(text);
	return needle
		? suggestions.filter((entry) => foldGrowerName(entry.name).includes(needle))
		: [...suggestions];
}

/** "Farm, mill · Colombia", shown beside a suggested name. */
export function growerSuggestionDetail(entry: CatalogGrowerSuggestion): string {
	const kinds = entry.kinds.map((kind) => KIND_LABELS[kind]).join(', ');
	return [kinds, entry.country ?? 'Any country'].filter(Boolean).join(' · ');
}

/** Selects exactly this name, in its country or, without one, in any country. */
export function selectGrowerSuggestion(entry: CatalogGrowerSuggestion): CatalogGrowerSelection {
	return {
		name: entry.name,
		exact: true,
		...(entry.country ? { countries: [entry.country] } : {})
	};
}

/** What is selected, in words: a whole name, or text found within names. */
export function growerSelectionLabel(selection: CatalogGrowerSelection): string {
	const name = selection.exact ? selection.name : `contains “${selection.name}”`;
	return selection.countries?.length ? `${name} (${selection.countries.join(' or ')})` : name;
}

export interface SourcingFact {
	label: string;
	value: string;
}

const NAME_FIELDS = [
	['site', 'farm'],
	['farmer', 'producer'],
	['producer', 'producer'],
	['cooperative', 'co-op'],
	['processing_site', 'mill']
] as const;

/**
 * Farm, producer, co-op, mill and certifications for the coffee detail.
 *
 * Parchment returns these fields to members only, so a coffee without the
 * certifications field gets none of them. A name held by two fields is listed
 * once under both kinds, and a coffee stating no certification gets no line:
 * it has not said whether it is certified.
 */
export function sourcingFacts(coffee: unknown): SourcingFact[] {
	if (!coffee || typeof coffee !== 'object' || !('certifications' in coffee)) return [];
	const row = coffee as Record<string, unknown>;

	const names = new Map<string, { value: string; labels: string[] }>();
	for (const [field, kind] of NAME_FIELDS) {
		const value = row[field];
		if (typeof value !== 'string' || !value.trim()) continue;
		const label = KIND_LABELS[kind];
		const known = names.get(foldGrowerName(value));
		if (!known) names.set(foldGrowerName(value), { value: value.trim(), labels: [label] });
		else if (!known.labels.includes(label)) known.labels.push(label);
	}

	const facts = new Map<string, string[]>();
	const add = (label: string, value: string) =>
		facts.set(label, [...(facts.get(label) ?? []), value]);
	for (const { value, labels } of names.values()) add(labels.join(' / '), value);
	if (Array.isArray(row.certifications)) {
		for (const value of new Set(row.certifications)) {
			if (typeof value === 'string' && value.trim()) add('Certifications', value.trim());
		}
	}
	return [...facts].map(([label, values]) => ({ label, value: values.join(', ') }));
}
