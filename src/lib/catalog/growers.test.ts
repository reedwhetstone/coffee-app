import { describe, expect, it } from 'vitest';
import {
	growerOptionsRequest,
	growerSelectionLabel,
	growerSuggestionDetail,
	matchGrowerSuggestions,
	readGrowerOptions,
	selectGrowerSuggestion,
	sourcingFacts
} from './growers';
import type { CatalogGrowerSuggestion } from './filterOptions';

const suggestion = (
	name: string,
	country: string | null,
	kinds: CatalogGrowerSuggestion['kinds'] = ['farm']
): CatalogGrowerSuggestion => ({ name, country, kinds, count: 1 });

describe('grower names', () => {
	it('reads the growers block, and null when the API returns none', () => {
		expect(readGrowerOptions({ values: {}, facets: {} })).toBeNull();
		expect(readGrowerOptions({ growers: { suggestions: 'x' } })).toBeNull();
		expect(
			readGrowerOptions({
				growers: {
					suggestions: [
						{ name: 'Finca A', country: null, kinds: ['farm', 'estate'], count: 2 },
						{ country: 'Peru' }
					],
					unnamed_coffee_count: 5
				}
			})
		).toEqual({
			suggestions: [{ name: 'Finca A', country: null, kinds: ['farm'], count: 2 }],
			unnamedCoffeeCount: 5
		});
	});

	it('matches whatever the case, accents, apostrophes and spacing', () => {
		const names = [
			suggestion('Fazenda Esperança', 'Brazil'),
			suggestion('Ka’ū  Farm', 'United States'),
			suggestion('Finca B', 'Peru')
		];
		expect(matchGrowerSuggestions(names, ' ESPERANCA ')).toEqual([names[0]]);
		expect(matchGrowerSuggestions(names, "ka'u farm")).toEqual([names[1]]);
		expect(matchGrowerSuggestions(names, '')).toEqual(names);
	});

	it('selects one exact name in its own country', () => {
		expect(selectGrowerSuggestion(suggestion('La Esperanza', 'Colombia'))).toEqual({
			name: 'La Esperanza',
			exact: true,
			countries: ['Colombia']
		});
		expect(selectGrowerSuggestion(suggestion('La Esperanza', null))).toEqual({
			name: 'La Esperanza',
			exact: true
		});
	});

	it('describes suggestions and selections', () => {
		expect(growerSuggestionDetail(suggestion('A', 'Peru', ['farm', 'mill']))).toBe(
			'Farm, Mill · Peru'
		);
		expect(growerSuggestionDetail(suggestion('A', null, ['co-op']))).toBe(
			'Co-op · Country not stated'
		);
		expect(growerSelectionLabel({ name: 'A', exact: true, countries: ['Peru'] })).toBe('A (Peru)');
		expect(growerSelectionLabel({ name: 'esper' })).toBe('contains “esper”');
	});

	it('asks for names under the other filters, without the name or the page', () => {
		const request = growerOptionsRequest({
			filters: { country: ['Peru'], grower: { name: 'A', exact: true, countries: ['Peru'] } },
			sortField: 'name',
			sortDirection: 'asc',
			showWholesale: true,
			wholesaleOnly: false
		});
		expect(request).toBe('/api/catalog/filters?country=Peru&growers=1');
	});
});

describe('sourcingFacts', () => {
	it('lists one name held by two fields once, under both kinds', () => {
		expect(
			sourcingFacts({
				certifications: ['Organic', 'Fair Trade'],
				site: 'Finca El Mirador',
				farmer: 'finca el  mirador',
				producer: 'Ana Morales',
				cooperative: ' ',
				processing_site: 'San Miguel'
			})
		).toEqual([
			{ label: 'Farm / Producer', value: 'Finca El Mirador' },
			{ label: 'Producer', value: 'Ana Morales' },
			{ label: 'Mill', value: 'San Miguel' },
			{ label: 'Certifications', value: 'Organic, Fair Trade' }
		]);
	});

	it('says nothing about certification when none is stated', () => {
		expect(sourcingFacts({ certifications: null, site: 'Finca A' })).toEqual([
			{ label: 'Farm', value: 'Finca A' }
		]);
	});

	it('shows nothing for a caller the API does not return these fields to', () => {
		expect(sourcingFacts({ site: 'Finca A' })).toEqual([]);
	});
});
