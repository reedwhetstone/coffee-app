import { describe, expect, it } from 'vitest';
import {
	activePricePresetId,
	catalogFilterLock,
	catalogSortAfterFilterChange,
	catalogSortOptions,
	decafFilterOptions,
	describeActiveCatalogFilters,
	isStatedScoreProtocol,
	scoreProtocolLabel,
	type CatalogFilterAccess
} from './filterModel';

const anonymous: CatalogFilterAccess = {
	canUseProcessFacets: false,
	canUseAdvancedFilters: false,
	canUsePriceRanges: false,
	canUseDecafFilter: false,
	canUsePriceScoreRanges: false,
	canUseAdvancedSorts: false,
	canUseWholesaleOnly: false
};
const freeAccount: CatalogFilterAccess = {
	...anonymous,
	canUsePriceRanges: true,
	canUseDecafFilter: true
};
const member: CatalogFilterAccess = {
	canUseProcessFacets: true,
	canUseAdvancedFilters: true,
	canUsePriceRanges: true,
	canUseDecafFilter: true,
	canUsePriceScoreRanges: true,
	canUseAdvancedSorts: true,
	canUseWholesaleOnly: true
};

const CONTROLS = [
	'price',
	'process',
	'decaf',
	'variety',
	'freshness',
	'grading',
	'elevation',
	'score',
	'wholesaleOnly',
	'advancedSort'
] as const;

function lockedControls(access: CatalogFilterAccess): string[] {
	return CONTROLS.filter((control) => catalogFilterLock(access, control) !== null);
}

describe('catalogFilterLock', () => {
	it('locks every gated control for anonymous visitors, with price asking for a free sign-in', () => {
		expect(lockedControls(anonymous)).toEqual([...CONTROLS]);
		expect(catalogFilterLock(anonymous, 'price')).toEqual({
			reason: 'Sign in with a free account to filter by price.',
			href: '/auth',
			action: 'Sign in free'
		});
		expect(catalogFilterLock(anonymous, 'process')).toMatchObject({ href: '/subscription' });
		expect(catalogFilterLock(anonymous, 'decaf')).toEqual({
			reason: 'Sign in with a free account to filter by decaf status.',
			href: '/auth',
			action: 'Sign in free'
		});
	});

	it('opens price and decaf for a signed-in free account', () => {
		expect(lockedControls(freeAccount)).toEqual(
			CONTROLS.filter((control) => control !== 'price' && control !== 'decaf')
		);
	});

	it('locks nothing for members', () => {
		expect(lockedControls(member)).toEqual([]);
	});
});

describe('decafFilterOptions', () => {
	it('uses only canonical facet counts and leaves Any uncounted', () => {
		expect(decafFilterOptions(undefined, undefined)).toEqual([
			{ value: 'any', label: 'Any', count: null },
			{ value: 'true', label: 'Decaf only', count: null },
			{ value: 'false', label: 'No decaf', count: null }
		]);
		expect(decafFilterOptions([], [])).toEqual([
			{ value: 'any', label: 'Any', count: null },
			{ value: 'true', label: 'Decaf only', count: 0 },
			{ value: 'false', label: 'No decaf', count: 0 }
		]);
		expect(
			decafFilterOptions(
				['true', 'false'],
				[
					{ value: 'true', count: 27 },
					{ value: 'false', count: 81 }
				]
			)
		).toEqual([
			{ value: 'any', label: 'Any', count: null },
			{ value: 'true', label: 'Decaf only', count: 27 },
			{ value: 'false', label: 'No decaf', count: 81 }
		]);
	});
});

describe('catalogSortOptions', () => {
	it('offers the curated list, with Purveyor Score locked below member level', () => {
		const { options, activeId } = catalogSortOptions(freeAccount, { field: null, direction: null });

		expect(activeId).toBe('recent');
		expect(options.map((option) => [option.label, option.locked === true])).toEqual([
			['Recently stocked', false],
			['Price, low to high', false],
			['Price, high to low', false],
			['Purveyor Score (listing completeness)', true],
			['Name, A to Z', false]
		]);
		expect(catalogSortOptions(member, { field: null, direction: null }).options[3].locked).toBe(
			undefined
		);
	});

	it('recognizes the curated sorts in a link, including the older price field name', () => {
		const active = (field: string | null, direction: 'asc' | 'desc' | null) =>
			catalogSortOptions(member, { field, direction }).activeId;

		expect(active('stocked_date', 'desc')).toBe('recent');
		expect(active('price_per_lb', 'asc')).toBe('price_asc');
		expect(active('cost_lb', 'desc')).toBe('price_desc');
		expect(active('purveyor_score', 'desc')).toBe('purveyor_score');
		expect(active('name', 'asc')).toBe('name');
	});

	it('keeps a retired sort from an older link selectable instead of changing the order', () => {
		const { options, activeId } = catalogSortOptions(member, {
			field: 'region',
			direction: 'asc'
		});

		expect(activeId).toBe('custom:region:asc');
		expect(options).toHaveLength(6);
		expect(options[5]).toEqual({
			id: 'custom:region:asc',
			label: 'Region, ascending',
			field: 'region',
			direction: 'asc'
		});
	});
});

describe('activePricePresetId', () => {
	it('names the preset a range matches, and nothing for a custom range', () => {
		expect(activePricePresetId({ min: '', max: '8' })).toBe('under_8');
		expect(activePricePresetId({ min: 8, max: 12 })).toBe('8_to_12');
		expect(activePricePresetId({ min: '12', max: '' })).toBe('over_12');
		expect(activePricePresetId({ min: '9', max: '11' })).toBeNull();
		expect(activePricePresetId(undefined)).toBeNull();
	});
});

describe('describeActiveCatalogFilters', () => {
	const none = { filters: {}, showWholesale: true, wholesaleOnly: false, includeUnstocked: false };

	it('lists nothing for the default view', () => {
		expect(describeActiveCatalogFilters(none)).toEqual([]);
	});

	it('labels each filter for a shopper, using the vocabulary for standardized codes', () => {
		const chips = describeActiveCatalogFilters(
			{
				...none,
				filters: {
					name: 'guji',
					country: ['Kenya', 'Ethiopia'],
					source: ['sweet_marias'],
					processing_base_method: 'wet_hulled',
					variety_code: ['pink_bourbon'],
					species_code: ['arabica'],
					drying_method_code: ['raised_bed'],
					has_additives: false,
					cost_lb: { min: '8', max: '' },
					elevation_masl: { min: '1500', max: '2000', includeUnknown: true },
					score_value: { min: '', max: '88' },
					stocked_days: '30'
				}
			},
			{
				varieties: [{ code: 'pink_bourbon', label: 'Pink Bourbon', parent_code: 'bourbon' }],
				species: [{ code: 'arabica', label: 'Arabica (C. arabica)', parent_code: null }],
				drying_methods: []
			}
		);

		expect(chips.map((chip) => chip.label)).toEqual([
			'Name: guji',
			'Process: Wet Hulled',
			'Origin: Kenya',
			'Origin: Ethiopia',
			"Supplier: Sweet Maria's",
			'Drying: Raised Bed',
			'Variety: Pink Bourbon',
			'Species: Arabica (C. arabica)',
			'Added ingredients: supplier says none',
			'Price: $8 and up per lb',
			'Elevation: 1,500 m to 2,000 m, or not stated',
			'Cup score: up to 88',
			'Stocked in the last 30 days'
		]);
	});

	it('shows both decaf selections distinctly and clears them as one boolean filter', () => {
		const base = {
			showWholesale: true,
			wholesaleOnly: false,
			includeUnstocked: false
		};
		const decafOnly = describeActiveCatalogFilters({
			...base,
			filters: { decaf: true }
		})[0];
		const noDecaf = describeActiveCatalogFilters({
			...base,
			filters: { decaf: false }
		})[0];

		expect(decafOnly).toMatchObject({
			id: 'decaf',
			label: 'Decaf only',
			remove: { kind: 'filter', key: 'decaf', value: '' },
			inPanel: true
		});
		expect(noDecaf).toMatchObject({ id: 'decaf', label: 'No decaf' });
	});

	it('removes one selected region without clearing the other regions', () => {
		const chips = describeActiveCatalogFilters({
			...none,
			filters: { region: ['Huila', 'Cauca'] }
		});
		expect(chips.map((chip) => chip.label)).toEqual(['Region: Huila', 'Region: Cauca']);
		expect(chips[0].remove).toEqual({ kind: 'filter', key: 'region', value: ['Cauca'] });
	});

	it('removes one value of a multi-value filter and clears a single-value one', () => {
		const chips = describeActiveCatalogFilters({
			...none,
			filters: { country: ['Kenya', 'Ethiopia'], region: 'Huila' }
		});

		expect(chips.find((chip) => chip.id === 'country:Kenya')?.remove).toEqual({
			kind: 'filter',
			key: 'country',
			value: ['Ethiopia']
		});
		expect(chips.find((chip) => chip.id === 'region')?.remove).toEqual({
			kind: 'filter',
			key: 'region',
			value: ''
		});
	});

	it('lists a repeated value once, so every chip has its own id', () => {
		const chips = describeActiveCatalogFilters({
			...none,
			filters: { country: ['Kenya', 'Kenya', 'Ethiopia'] }
		});

		expect(chips.map((chip) => chip.id)).toEqual(['country:Kenya', 'country:Ethiopia']);
		expect(chips[0].remove).toEqual({ kind: 'filter', key: 'country', value: ['Ethiopia'] });
	});

	it('still lists filters from an older link whose controls are retired', () => {
		const chips = describeActiveCatalogFilters({
			...none,
			filters: {
				grade: 'SHB',
				appearance: 'EP',
				type: 'Importer',
				processing: 'Natural',
				processing_confidence_min: 0.8,
				cultivar_detail: 'Caturra'
			}
		});

		expect(chips.map((chip) => chip.label)).toEqual([
			'Process: Natural',
			'Variety name: Caturra',
			'Importer type: Importer',
			'Grade text: SHB',
			'Appearance: EP',
			'How sure we are of the processing: sure or better'
		]);
	});

	it('lists the supplier scope and out-of-stock listing, and separates row filters from panel ones', () => {
		const hobbyist = describeActiveCatalogFilters({
			filters: { name: 'guji', region: 'Huila' },
			showWholesale: false,
			wholesaleOnly: false,
			includeUnstocked: true
		});

		expect(hobbyist.map((chip) => [chip.label, chip.inPanel])).toEqual([
			['Name: guji', false],
			['Region: Huila', true],
			['Hobbyist suppliers only', true],
			['Including out of stock', false]
		]);
		expect(
			describeActiveCatalogFilters({ ...none, wholesaleOnly: true }).map((chip) => chip.label)
		).toEqual(['Wholesale suppliers only']);
	});
});

describe('cup score sorting', () => {
	const labels = (protocol: string | null, current = { field: null, direction: null } as const) =>
		catalogSortOptions(member, current, protocol).options.map((option) => option.label);

	it('is offered only while one stated protocol is selected', () => {
		expect(labels(null)).not.toContain('Cup score, high to low');
		expect(labels('supplier_unspecified')).not.toContain('Cup score, high to low');
		expect(labels('made_up')).not.toContain('Cup score, high to low');
		expect(labels('sca_2004')).toEqual([
			'Recently stocked',
			'Price, low to high',
			'Price, high to low',
			'Purveyor Score (listing completeness)',
			'Cup score, high to low',
			'Name, A to Z'
		]);
	});

	it('is the active entry for a score sort under a stated protocol, and locked below member level', () => {
		const sorted = { field: 'score_value', direction: 'desc' } as const;

		expect(catalogSortOptions(member, sorted, 'q_arabica').activeId).toBe('cup_score');
		expect(
			catalogSortOptions(freeAccount, sorted, 'q_arabica').options.find(
				(option) => option.id === 'cup_score'
			)?.locked
		).toBe(true);
	});

	it('keeps a score sort from an older link as its own entry when no stated protocol is selected', () => {
		const { options, activeId } = catalogSortOptions(
			member,
			{ field: 'score_value', direction: 'desc' },
			null
		);

		expect(activeId).toBe('custom:score_value:desc');
		expect(options.at(-1)?.label).toBe('Cup score, descending');
	});

	it('names the protocols and tells stated ones apart', () => {
		expect(scoreProtocolLabel('supplier_unspecified')).toBe('Protocol not stated');
		expect(scoreProtocolLabel('coe')).toBe('Cup of Excellence');
		expect(['sca_2004', 'cva_affective', 'q_arabica', 'coe'].every(isStatedScoreProtocol)).toBe(
			true
		);
		expect([null, '', 'supplier_unspecified', 'made_up'].some(isStatedScoreProtocol)).toBe(false);
	});
});

describe('grade and quality chips', () => {
	const none = { filters: {}, showWholesale: true, wholesaleOnly: false, includeUnstocked: false };
	const grades = [
		{
			code: 'KE:AA',
			label: 'Kenya AA',
			description: '',
			dimensions: ['size'],
			sort_order: 100
		}
	];

	it('labels each filter, using the grade vocabulary where it has the code', () => {
		const chips = describeActiveCatalogFilters(
			{
				...none,
				filters: {
					grade_code: ['KE:AA', 'XX:NEW'],
					peaberry: true,
					lab_analyzed: true,
					screen_size: { min: '15', max: '', includeUnknown: true },
					moisture_max: 11.5,
					score_protocol: 'supplier_unspecified'
				}
			},
			null,
			grades
		);

		expect(chips.map((chip) => chip.label)).toEqual([
			'Grade: Kenya AA',
			'Grade: XX:NEW',
			'Peaberry',
			'Lab analyzed',
			'Screen size: 15 and up, or not stated',
			'Moisture: up to 11.5%',
			'Cup score protocol: Protocol not stated'
		]);
		expect(chips.every((chip) => chip.inPanel)).toBe(true);
	});

	it('removes one grade and keeps the others', () => {
		const chips = describeActiveCatalogFilters(
			{ ...none, filters: { grade_code: ['KE:AA', 'ET:G1'] } },
			null,
			grades
		);

		expect(chips[0].remove).toEqual({ kind: 'filter', key: 'grade_code', value: ['ET:G1'] });
	});

	it('names the lock for the whole section', () => {
		expect(catalogFilterLock(freeAccount, 'grading')).toMatchObject({
			reason: 'Members filter by grade, screen size, moisture, growing elevation and cup score.',
			href: '/subscription'
		});
		expect(catalogFilterLock(member, 'grading')).toBeNull();
	});
});

describe('catalogSortAfterFilterChange', () => {
	const cupScore = { sortField: 'score_value', sortDirection: 'desc' } as const;
	const defaultSort = { sortField: null, sortDirection: null };

	it('ends a cup score order when a change leaves its stated protocol', () => {
		const before = { country: ['Kenya'], score_protocol: 'sca_2004' };

		expect(catalogSortAfterFilterChange(cupScore, before, { country: ['Kenya'] })).toEqual(
			defaultSort
		);
		expect(catalogSortAfterFilterChange(cupScore, before, {})).toEqual(defaultSort);
		expect(
			catalogSortAfterFilterChange(cupScore, before, { score_protocol: 'supplier_unspecified' })
		).toEqual(defaultSort);
	});

	it('keeps a cup score order while a stated protocol stays selected', () => {
		const before = { score_protocol: 'sca_2004' };

		expect(
			catalogSortAfterFilterChange(cupScore, before, { ...before, country: ['Kenya'] })
		).toEqual(cupScore);
		expect(catalogSortAfterFilterChange(cupScore, before, { score_protocol: 'coe' })).toEqual(
			cupScore
		);
	});

	it('leaves other sorts, and a cup score order that never had a protocol, as they are', () => {
		const price = { sortField: 'price_per_lb', sortDirection: 'asc' } as const;

		expect(catalogSortAfterFilterChange(price, { score_protocol: 'sca_2004' }, {})).toEqual(price);
		expect(catalogSortAfterFilterChange(cupScore, { country: ['Kenya'] }, {})).toEqual(cupScore);
	});
});

describe('processing chips', () => {
	const labels = (filters: Record<string, unknown>) =>
		describeActiveCatalogFilters({
			filters: filters as never,
			showWholesale: true,
			wholesaleOnly: false,
			includeUnstocked: false
		}).map((chip) => chip.label);

	it('keeps a removable, plainly worded chip for filters only an older link can set', () => {
		expect(labels({ processing_disclosure_level: 'high_detail' })).toEqual([
			'Processing listed: Fermentation time or added ingredients'
		]);
		expect(labels({ processing_disclosure_level: 'none' })).toEqual(['Processing listed: Nothing']);
		expect(labels({ processing_confidence_min: 0.9 })).toEqual([
			'How sure we are of the processing: very sure'
		]);
	});

	it('gives each fermentation time its own removable chip', () => {
		expect(
			describeActiveCatalogFilters({
				filters: { fermentation_time: ['under_1_day', '3_days_or_more'] },
				showWholesale: true,
				wholesaleOnly: false,
				includeUnstocked: false
			})
		).toEqual([
			{
				id: 'fermentation_time:under_1_day',
				label: 'Fermentation time: Under 1 day',
				remove: { kind: 'filter', key: 'fermentation_time', value: ['3_days_or_more'] },
				inPanel: true
			},
			{
				id: 'fermentation_time:3_days_or_more',
				label: 'Fermentation time: 3 days or more',
				remove: { kind: 'filter', key: 'fermentation_time', value: ['under_1_day'] },
				inPanel: true
			}
		]);
	});

	it('names added ingredients plainly, and mossto the same way in fermentation', () => {
		expect(labels({ process_additive: 'mossto' })).toEqual([
			'Added ingredient: Coffee cherry juice (mossto)'
		]);
		expect(labels({ fermentation_type: 'Mossto' })).toEqual([
			'Fermentation: Coffee cherry juice (mossto)'
		]);
		expect(labels({ process_additive: 'none' })).toEqual(['Added ingredient: supplier says none']);
		expect(labels({ has_additives: true })).toEqual(['Added ingredients: any']);
	});
});

describe('certification and farm or producer chips', () => {
	it('removes one certification at a time, and a name together with its country', () => {
		const chips = describeActiveCatalogFilters({
			filters: {
				certification: ['Organic', 'Fair Trade'],
				grower: { name: 'La Esperanza', exact: true, countries: ['Colombia'] }
			},
			showWholesale: true,
			wholesaleOnly: false,
			includeUnstocked: false
		});
		expect(chips.map(({ label, remove, inPanel }) => ({ label, remove, inPanel }))).toEqual([
			{
				label: 'Certification: Organic',
				remove: { kind: 'filter', key: 'certification', value: ['Fair Trade'] },
				inPanel: true
			},
			{
				label: 'Certification: Fair Trade',
				remove: { kind: 'filter', key: 'certification', value: ['Organic'] },
				inPanel: true
			},
			{
				label: 'Farm or producer: La Esperanza (Colombia)',
				remove: { kind: 'filter', key: 'grower', value: '' },
				inPanel: true
			}
		]);
	});
});

describe('flavor chips', () => {
	const berry = {
		code: 'berry',
		label: 'Berry',
		count: 3,
		notes: [
			{ code: 'berry', label: 'Berry', count: 1 },
			{ code: 'blueberry', label: 'Blueberry', count: 2 }
		]
	};
	const chips = (groups: (typeof berry)[] | null) =>
		describeActiveCatalogFilters(
			{
				filters: { flavor_group: ['berry'], flavor_note: ['berry', 'blueberry'] },
				showWholesale: true,
				wholesaleOnly: false,
				includeUnstocked: false
			},
			null,
			null,
			groups
		);

	it('tells a group from the note with the same name, and removes one at a time', () => {
		expect(chips([berry]).map(({ id, label, remove }) => ({ id, label, remove }))).toEqual([
			{
				id: 'flavor_group:berry',
				label: 'Flavor group: Berry',
				remove: { kind: 'filter', key: 'flavor_group', value: [] }
			},
			{
				id: 'flavor_note:berry',
				label: 'Flavor: Berry (general)',
				remove: { kind: 'filter', key: 'flavor_note', value: ['blueberry'] }
			},
			{
				id: 'flavor_note:blueberry',
				label: 'Flavor: Blueberry',
				remove: { kind: 'filter', key: 'flavor_note', value: ['berry'] }
			}
		]);
	});

	it('still names each chip before the list has loaded', () => {
		expect(chips(null).map((chip) => chip.label)).toEqual([
			'Flavor group: Berry',
			'Flavor: Berry',
			'Flavor: Blueberry'
		]);
	});
});
