import { describe, expect, it } from 'vitest';
import { comparisonText } from './compareDisplay';
import { hasProcessingDetails, processingFacts, processingLine } from './processingFacts';

describe('fermentation time', () => {
	const time = (hours: number | null) =>
		processingFacts({ fermentation_duration_hours: hours }).fermentationTime;

	it('is shown as stated, in days when it is whole days', () => {
		expect(time(16)).toBe('16 hours');
		expect(time(36)).toBe('36 hours');
		expect(time(96)).toBe('4 days (96 hours)');
	});

	it('is absent for missing or impossible values', () => {
		for (const hours of [null, 0, -3, Number.NaN]) expect(time(hours)).toBeNull();
	});
});

describe('stored fermentation range', () => {
	const range = (min: number | null, max: number | null, single = min ?? max) => ({
		processing_base_method: 'Washed',
		fermentation_hours_min: min,
		fermentation_hours_max: max,
		fermentation_duration_hours: single,
		// The summary never overrules a stored range.
		processing_notes: 'Fermented for 24 hours.'
	});

	it.each([
		[24, 36, '24 to 36 hours', '24 to 36 hours'],
		[48, 72, '2 to 3 days (48 to 72 hours)', '2 to 3 days'],
		[24, 72, '24 to 72 hours', '24 to 72 hours'],
		[60, 72, '60 to 72 hours', '60 to 72 hours'],
		[null, 24, 'Up to 24 hours', 'up to 24 hours'],
		[null, 72, 'Up to 3 days (72 hours)', 'up to 3 days'],
		[48, null, 'At least 2 days (48 hours)', 'at least 2 days'],
		[12.55, 14, '12.6 to 14 hours', '12.6 to 14 hours']
	])('shows %s to %s as the supplier gave it', (min, max, full, short) => {
		expect(processingFacts(range(min, max)).fermentationTime).toBe(full);
		expect(processingLine(range(min, max))).toBe(`Washed, ${short}`);
		if (full.includes('12.6')) return;
		// Parchment already writes the comparison's cell in the same words.
		expect(comparisonText({ key: 'fermentation_time' }, full)).toBe(full);
	});

	it('reads equal ends as one time', () => {
		expect(processingFacts(range(96, 96)).fermentationTime).toBe('4 days (96 hours)');
		expect(processingLine(range(96, 96))).toBe('Washed, 4 days');
	});
});

describe('processing facts', () => {
	it('uses plain ingredient names and keeps explicit none apart from unknown', () => {
		const added = (process_additives: string[] | null) =>
			processingFacts({ process_additives }).added;
		expect(added(['yeast', 'mossto', 'starter-culture'])).toBe(
			'Yeast, coffee cherry juice (mossto), starter culture'
		);
		expect(added(['none'])).toBe('None');
		expect(added(['unspecified'])).toBeNull();
		expect(added([])).toBeNull();
		expect(added(null)).toBeNull();
	});

	it('explains mossto the same way when it is the fermentation', () => {
		expect(processingFacts({ fermentation_type: 'Mossto' }).fermentation).toBe(
			'Coffee cherry juice (mossto)'
		);
		expect(processingFacts({ fermentation_type: 'None Stated' }).fermentation).toBeNull();
	});

	it('drops a summary that only repeats the facts', () => {
		const coffee = { processing_base_method: 'Washed', drying_method: 'Patio' };
		expect(processingFacts({ ...coffee, processing_notes: 'Fully washed process' }).summary).toBe(
			null
		);
		expect(
			processingFacts({ ...coffee, processing_notes: 'Washed in spring water.' }).summary
		).toBe('Washed in spring water.');
	});
});

describe('processing line', () => {
	it('joins method, fermentation and time', () => {
		expect(
			processingLine({
				processing_base_method: 'Natural',
				fermentation_type: 'Anaerobic',
				fermentation_duration_hours: 96
			})
		).toBe('Natural, anaerobic, 4 days');
		expect(
			processingLine({
				processing_base_method: 'Honey',
				fermentation_type: 'Carbonic Maceration',
				fermentation_duration_hours: 72
			})
		).toBe('Honey, carbonic maceration, 3 days');
	});

	it('gives a public row the listed method, without repeating the fermentation in it', () => {
		expect(processingLine({ processing: 'Washed' })).toBe('Washed');
		expect(
			processingLine({ processing: 'Anaerobic Natural', fermentation_type: 'Anaerobic' })
		).toBe('Anaerobic Natural');
		expect(processingLine({})).toBeNull();
	});

	it('keeps the farm method of a decaf coffee on a public row', () => {
		for (const decafMethod of [undefined, null, { label: 'Swiss Water' }]) {
			const coffee = { processing: 'Washed', decaffeinated: true, decafMethod };
			expect(processingLine(coffee)).toBe('Washed');
			expect(processingFacts(coffee).method).toBe('Washed');
		}
	});

	it('leaves decaffeination to the decaf badge', () => {
		for (const processing of ['Swiss Water Decaf', 'EA Decaf', 'Decaf', 'Unknown'])
			expect(processingLine({ processing, decaffeinated: true })).toBeNull();
	});
});

it('tells a public row from a member row whose supplier gave nothing', () => {
	expect(hasProcessingDetails({ processing: 'Washed' })).toBe(false);
	expect(hasProcessingDetails({ processing: 'Washed', processing_base_method: null })).toBe(true);
	expect(hasProcessingDetails(null)).toBe(false);
});
