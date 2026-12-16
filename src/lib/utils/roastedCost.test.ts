import { describe, expect, it } from 'vitest';
import { estimateBag, weightedLoss, estimateRoastedCost, type RoastQuote } from './roastedCost';

const example: RoastQuote = { weight: '10', price: '6', basis: 'pound', freight: '8', loss: '15' };
function calculate(changes: Partial<RoastQuote> = {}) {
	return estimateRoastedCost({ ...example, ...changes });
}
describe('green to roasted coffee cost', () => {
	it('charges freight once for either quote basis', () => {
		const expected = { coffee: 60, freight: 8, total: 68, roasted: 8.5, perLb: 8, loss: 15 };
		expect(calculate().result).toEqual(expected);
		expect(calculate({ basis: 'lot', price: '60' }).result).toEqual(expected);
	});
	it('retains full precision through fractional weight and loss', () => {
		expect(
			calculate({ weight: '.75', price: '5.999', freight: '0.50', loss: '16.25' }).result?.perLb
		).toBeCloseTo((0.75 * 5.999 + 0.5) / (0.75 * 0.8375), 10);
	});
	it('distinguishes unknown freight from free shipping and accepts zero loss', () => {
		expect(calculate({ freight: ' ', loss: '0' }).result).toMatchObject({
			freight: null,
			perLb: 6
		});
		expect(calculate({ freight: '0', loss: '0' }).result).toMatchObject({ freight: 0, perLb: 6 });
	});
	it.each([
		['price', ''],
		['price', '1e3'],
		['price', '-3'],
		['freight', '-2'],
		['freight', 'free'],
		['weight', '0'],
		['weight', '-5'],
		['weight', 'Infinity'],
		['weight', ''],
		['loss', ''],
		['loss', '100'],
		['loss', '110'],
		['loss', '-0.1'],
		['loss', '0x10']
	])('rejects %s = %s', (key, value) => {
		const estimate = calculate({ [key]: value });
		expect(estimate.result).toBeNull();
		expect(estimate.errors).toHaveProperty(key);
	});
});

describe('projected bag economics', () => {
	const bag = { ounces: '12', sale: '18', roasting: '2', packaging: '0.5', target: '50' };
	it('applies roasting by output weight and packaging once, and uses revenue for margin', () => {
		const result = estimateBag(8, bag).result!;
		expect(result.cost).toBe(8);
		expect(result.contribution).toBe(10);
		expect(result.margin).toBeCloseTo(55.55556);
		expect(result.required).toBe(16);
	});
	it('rounds target prices up and preserves losses', () => {
		const result = estimateBag(8, { ...bag, sale: '4', target: '40' }).result!;
		expect(result.margin).toBe(-100);
		expect(result.required).toBe(13.34);
	});
	it.each([
		{ ounces: '0' },
		{ target: '100' },
		{ packaging: '-1' },
		{ roasting: '' },
		{ sale: '0' }
	])('rejects invalid scenarios: %o', (change) =>
		expect(estimateBag(8, { ...bag, ...change }).result).toBeNull()
	);
	it('weights loss by paired inputs only', () => {
		const loss = weightedLoss([
			{ oz_in: 16, oz_out: 12 },
			{ oz_in: 32, oz_out: 28 },
			{ oz_in: 8, oz_out: null },
			{ oz_in: 1, oz_out: 2 }
		]);
		expect(loss.count).toBe(2);
		expect(loss.percent).toBeCloseTo(16.66667);
		expect(weightedLoss([]).percent).toBeNull();
	});
});
