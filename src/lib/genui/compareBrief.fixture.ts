import type { CatalogComparison } from '$lib/catalog/compareTypes';

export const comparisonFixture = {
	quantityLbs: 5,
	bestPriceLotIds: [2],
	missingIds: [],
	lots: [
		{
			id: 1,
			name: 'Brazil Lot',
			source: 'burman',
			link: null,
			stocked: true,
			wholesale: false,
			price: {}
		},
		{
			id: 2,
			name: 'Guatemala Lot',
			source: 'smokin_beans',
			link: null,
			stocked: true,
			wholesale: false,
			price: {}
		}
	],
	rows: [
		{
			key: 'price_at_quantity',
			group: 'Price',
			label: 'Price at 5 lb',
			values: [9.19, 6.49],
			relation: 'different',
			bestLotIds: [2]
		},
		{
			key: 'process',
			group: 'Process',
			label: 'Process',
			values: ['Washed', null],
			relation: 'different',
			bestLotIds: []
		}
	]
} as unknown as CatalogComparison;
