import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import CompareTable from './CompareTable.svelte';
import type { CatalogComparison } from '$lib/catalog/compareTypes';

const lot = (id: number, name: string, atQuantityLb: number | null, minOrderLbs = 1) => ({
	id,
	name,
	source: 'burman',
	link: null,
	stocked: true,
	wholesale: false,
	price: {
		quantityLbs: 5,
		atQuantityLb,
		smallestTierLb: atQuantityLb,
		minOrderLbs,
		tiers: [],
		originMedianLb: null,
		vsOriginMedianPct: null
	}
});

const comparison: CatalogComparison = {
	quantityLbs: 5,
	bestPriceLotIds: [2],
	missingIds: [],
	lots: [lot(1, 'Brazil Lot', 9.19), lot(2, 'Guatemala Lot', 6.49), lot(3, 'Bulk Lot', null, 10)],
	rows: [
		{
			key: 'price_at_quantity',
			group: 'Price',
			label: 'Price at 5 lb',
			values: [9.19, 6.49, null],
			relation: 'different',
			bestLotIds: [2]
		},
		{
			key: 'market',
			group: 'Availability',
			label: 'Market',
			values: ['Retail', 'Retail', 'Retail'],
			relation: 'same',
			bestLotIds: []
		},
		{
			key: 'drying',
			group: 'Process',
			label: 'Drying',
			values: [null, 'Raised beds', null],
			relation: 'partial',
			bestLotIds: []
		}
	]
};

afterEach(() => cleanup());

describe('CompareTable', () => {
	it('marks the cheapest lot, collapses matching rows, and labels unstated values', () => {
		render(CompareTable, {
			comparison,
			quantityOptions: [1, 5, 10],
			onQuantityChange: vi.fn(),
			onRemove: vi.fn()
		});
		const priceRow = screen.getByRole('rowheader', { name: 'Price at 5 lb' }).closest('tr')!;
		expect(within(priceRow).getByText('$6.49/lb')).toBeInTheDocument();
		expect(within(priceRow).getByText('Lowest')).toBeInTheDocument();
		expect(within(priceRow).getByText('Minimum order 10 lb')).toBeInTheDocument();
		expect(screen.getByText('Lowest at 5 lb')).toBeInTheDocument();

		const marketRow = screen.getByRole('rowheader', { name: 'Market' }).closest('tr')!;
		expect(within(marketRow).getByText('Same for all')).toBeInTheDocument();
		expect(within(marketRow).getAllByRole('cell')).toHaveLength(1);

		const dryingRow = screen.getByRole('rowheader', { name: 'Drying' }).closest('tr')!;
		expect(within(dryingRow).getAllByText('Not stated')).toHaveLength(2);
		expect(screen.getByText('2 of 3 facts differ')).toBeInTheDocument();
	});

	it('shows baseline deltas, hides matching rows, and reports quantity and removal', async () => {
		const onQuantityChange = vi.fn();
		const onRemove = vi.fn();
		render(CompareTable, { comparison, quantityOptions: [1, 5, 10], onQuantityChange, onRemove });

		await fireEvent.click(screen.getAllByRole('button', { name: 'Set as baseline' })[0]);
		expect(screen.getByText('−$2.70 (−29.4%) vs baseline')).toBeInTheDocument();

		await fireEvent.click(screen.getByLabelText('Show differences only'));
		expect(screen.queryByRole('rowheader', { name: 'Market' })).toBeNull();

		await fireEvent.change(screen.getByRole('combobox'), { target: { value: '10' } });
		expect(onQuantityChange).toHaveBeenCalledWith(10);

		await fireEvent.click(
			screen.getByRole('button', { name: 'Remove Guatemala Lot from comparison' })
		);
		expect(onRemove).toHaveBeenCalledWith(2);
	});

	it('labels a missing origin benchmark as unavailable rather than not stated', () => {
		render(CompareTable, {
			comparison: {
				...comparison,
				rows: [
					{
						key: 'vs_origin_median',
						group: 'Price',
						label: 'Versus origin median (%)',
						values: [12.5, null, null],
						relation: 'partial',
						bestLotIds: []
					}
				]
			},
			quantityOptions: [1, 5, 10],
			onQuantityChange: vi.fn(),
			onRemove: vi.fn()
		});
		const row = screen.getByRole('rowheader', { name: 'Versus origin median (%)' }).closest('tr')!;
		expect(within(row).getByText('+12.5%')).toBeInTheDocument();
		expect(within(row).getAllByText('Benchmark unavailable')).toHaveLength(2);
		expect(within(row).queryByText('Not stated')).toBeNull();
	});

	it('shows fermentation time and added ingredients, and says when neither is stated', () => {
		const row = (key: string, label: string, values: (string | null)[]) => ({
			key,
			group: 'Process' as const,
			label,
			values,
			relation: 'partial' as const,
			bestLotIds: []
		});
		render(CompareTable, {
			comparison: {
				...comparison,
				rows: [
					row('fermentation_time', 'Fermentation time', [
						'24 to 36 hours',
						'4 days (96 hours)',
						null
					]),
					row('drying', 'Drying', ['Sun-dried (surface not stated), Raised beds', 'Patio', null]),
					row('added_ingredients', 'Added ingredients', ['Yeast, fruit', 'None', null])
				]
			},
			quantityOptions: [1, 5, 10],
			onQuantityChange: vi.fn(),
			onRemove: vi.fn()
		});
		const cells = (name: string) =>
			within(screen.getByRole('rowheader', { name }).closest('tr')!)
				.getAllByRole('cell')
				.map((cell) => cell.textContent?.trim());
		expect(cells('Fermentation time')).toEqual([
			'24 to 36 hours',
			'About 4 days (96 hours)',
			'Not stated'
		]);
		expect(cells('Drying')).toEqual(['Sun-dried, raised beds', 'Patio', 'Not stated']);
		expect(cells('Added ingredients')).toEqual(['Yeast, fruit', 'None', 'Not stated']);
		expect(document.body.textContent).not.toMatch(/disclos|Not read yet/i);
	});

	it('labels other derived rows by why the value is missing', () => {
		render(CompareTable, {
			comparison: {
				...comparison,
				rows: [
					{
						key: 'flavor_notes',
						group: 'Taste',
						label: 'Flavor notes',
						values: [null, 'Lemon, Caramel', null],
						relation: 'partial',
						bestLotIds: []
					},
					{
						key: 'purveyor_score',
						group: 'Listing',
						label: 'Purveyor Score (listing completeness)',
						values: [82, null, 74],
						relation: 'different',
						bestLotIds: []
					}
				]
			},
			quantityOptions: [1, 5, 10],
			onQuantityChange: vi.fn(),
			onRemove: vi.fn()
		});
		const cells = (name: string) => within(screen.getByRole('rowheader', { name }).closest('tr')!);
		expect(cells('Flavor notes').getAllByText('No flavor notes')).toHaveLength(2);
		expect(cells('Flavor notes').getByText('Lemon, Caramel')).toBeInTheDocument();
		expect(
			cells('Purveyor Score (listing completeness)').getByText('Not scored')
		).toBeInTheDocument();
		expect(screen.getByRole('table').textContent).not.toMatch(/not stated|disclos/i);
	});

	it('shows structured decaf facts and does not override a false value with a stale process label', () => {
		render(CompareTable, {
			comparison: {
				...comparison,
				rows: [
					{
						key: 'process',
						group: 'Process',
						label: 'Process',
						values: ['Washed', 'Swiss Water Decaf', 'Natural'],
						relation: 'different',
						bestLotIds: []
					},
					{
						key: 'decaffeinated',
						group: 'Process',
						label: 'Decaf',
						values: ['Yes', 'No', 'No'],
						relation: 'different',
						bestLotIds: []
					},
					{
						key: 'decaf_method',
						group: 'Process',
						label: 'Decaf method',
						values: ['Swiss Water', null, null],
						relation: 'partial',
						bestLotIds: []
					}
				]
			},
			quantityOptions: [1, 5, 10],
			onQuantityChange: vi.fn(),
			onRemove: vi.fn()
		});

		expect(screen.getByLabelText('Decaf · Swiss Water')).toBeInTheDocument();
		expect(screen.getAllByLabelText('Decaf · Swiss Water')).toHaveLength(1);
		expect(screen.getByRole('rowheader', { name: 'Decaf' })).toBeInTheDocument();
		expect(screen.getByRole('rowheader', { name: 'Decaf method' })).toBeInTheDocument();
	});

	it('falls back to a legacy process label when comparison status rows are absent', () => {
		render(CompareTable, {
			comparison: {
				...comparison,
				rows: [
					{
						key: 'process',
						group: 'Process',
						label: 'Process',
						values: ['Washed', 'Swiss Water Decaf', 'Natural'],
						relation: 'different',
						bestLotIds: []
					}
				]
			},
			quantityOptions: [1, 5, 10],
			onQuantityChange: vi.fn(),
			onRemove: vi.fn()
		});

		expect(screen.getByLabelText('Decaf · Swiss Water')).toBeInTheDocument();
		expect(screen.getAllByLabelText('Decaf · Swiss Water')).toHaveLength(1);
	});

	it('shows grading rows in their own group between Coffee and Taste', () => {
		render(CompareTable, {
			comparison: {
				...comparison,
				rows: [
					{
						key: 'flavor_notes',
						group: 'Taste',
						label: 'Flavor notes',
						values: ['Lemon', null, null],
						relation: 'partial',
						bestLotIds: []
					},
					{
						key: 'moisture',
						group: 'Grading',
						label: 'Moisture',
						values: ['10.8%', '11.2%', null],
						relation: 'different',
						bestLotIds: []
					},
					{
						key: 'variety',
						group: 'Coffee',
						label: 'Variety',
						values: ['Bourbon', 'Bourbon', 'Bourbon'],
						relation: 'same',
						bestLotIds: []
					}
				]
			},
			quantityOptions: [1, 5, 10],
			onQuantityChange: vi.fn(),
			onRemove: vi.fn()
		});
		const headings = screen.getAllByRole('columnheader').map((cell) => cell.textContent?.trim());
		expect(headings.filter((text) => ['Coffee', 'Grading', 'Taste'].includes(text ?? ''))).toEqual([
			'Coffee',
			'Grading',
			'Taste'
		]);
		const row = screen.getByRole('rowheader', { name: 'Moisture' }).closest('tr')!;
		expect(within(row).getByText('10.8%')).toBeInTheDocument();
		expect(within(row).getByText('11.2%')).toBeInTheDocument();
		expect(within(row).getByText('Not stated')).toBeInTheDocument();
	});

	it('draws a group it does not know about after the known ones', () => {
		render(CompareTable, {
			comparison: {
				...comparison,
				rows: [
					{
						key: 'future_row',
						group: 'Certifications' as never,
						label: 'Organic',
						values: ['Yes', 'No', null],
						relation: 'different',
						bestLotIds: []
					},
					{
						key: 'variety',
						group: 'Coffee',
						label: 'Variety',
						values: ['Bourbon', 'Bourbon', 'Bourbon'],
						relation: 'same',
						bestLotIds: []
					}
				]
			},
			quantityOptions: [1, 5, 10],
			onQuantityChange: vi.fn(),
			onRemove: vi.fn()
		});
		const headings = screen.getAllByRole('columnheader').map((cell) => cell.textContent?.trim());
		expect(headings.indexOf('Certifications')).toBeGreaterThan(headings.indexOf('Coffee'));
		expect(screen.getByRole('rowheader', { name: 'Organic' })).toBeInTheDocument();
	});

	it('keeps a shared quantity outside the presets selectable', () => {
		render(CompareTable, {
			comparison: { ...comparison, quantityLbs: 3 },
			quantityOptions: [1, 5, 10],
			onQuantityChange: vi.fn(),
			onRemove: vi.fn()
		});
		const picker = screen.getByRole('combobox') as HTMLSelectElement;
		expect(picker.value).toBe('3');
		expect(
			within(picker)
				.getAllByRole('option')
				.map((option) => option.textContent)
		).toEqual(['1 lb', '3 lb', '5 lb', '10 lb']);
	});
});
