import { describe, expect, it } from 'vitest';
import { hasProcessingDetails, processingFacts, processingLine } from './processingFacts';

const time = (hours: number | null, notes: string | null = null) =>
	processingFacts({ fermentation_duration_hours: hours, processing_notes: notes }).fermentationTime;

describe('fermentation time', () => {
	it('is exact only when the description states the same time', () => {
		expect(time(96, 'Fermented in airtight bags for 96 hours, then sun-dried.')).toBe(
			'4 days (96 hours)'
		);
		expect(time(240, 'Fermented anaerobically for 10 days at 15-18°C.')).toBe(
			'10 days (240 hours)'
		);
		expect(time(16, 'Dry-fermented for around 16 hours, then patio-dried for 10–12 days.')).toBe(
			'16 hours'
		);
	});

	it('shows the stated range whichever end or middle was stored', () => {
		expect(time(24, 'Fermented for 24 to 72 hours, then washed.')).toBe('24 to 72 hours');
		expect(time(15, 'Dry fermentation 14-16 hours, washed.')).toBe('14 to 16 hours');
		expect(time(18, '12–18-hour fermentation; patio-dried.')).toBe('12 to 18 hours');
		expect(time(120, 'Anaerobically fermented for 5–10 days, then dried on raised beds.')).toBe(
			'5 to 10 days'
		);
		expect(time(72, 'Fermented for up to 72 hours; dried for 7–12 days.')).toBe('Up to 72 hours');
	});

	it.each([
		[48, 'Fermented for 24 to 72 hours then dried on raised beds.', '24 to 72 hours'],
		[48, 'Fermented for 24 to 72 hours, then dried on raised beds.', '24 to 72 hours'],
		[48, 'Fermented for 24 to 72 hours and slowly sun-dried for 10 to 12 days.', '24 to 72 hours'],
		[12, 'Coffee ferments for 12 to 17 hours before being washed and dried.', '12 to 17 hours'],
		[18, '18 to 24 hours of fermentation followed by roughly 5 days of drying.', '18 to 24 hours'],
		[48, 'Fermented with yeast for 24 to 72 hours. Dried on raised beds.', '24 to 72 hours'],
		[48, 'Rested in cherry then fermented for 24 to 72 hours.', '24 to 72 hours'],
		[48, 'Dried on patios after 24 to 72 hours of fermentation.', '24 to 72 hours'],
		[24, 'Fermented for up to 24 hours before drying on raised beds.', 'Up to 24 hours'],
		[24, 'Fermented dry for 24–38 hours, then washed.', '24 to 38 hours'],
		[16, 'Fermentation for 16–24 hours dry. Washed twice.', '16 to 24 hours'],
		[15, 'Pulped, dry fermented 15-18h, washed, soaked 15-20h.', '15 to 18 hours'],
		[36, 'Mucilage removed, then 36h fermentation, dried on raised beds.', '36 hours'],
		[42, 'Cherries are fermented between 42 and 72 hours and hand-washed.', '42 to 72 hours']
	])('gives each time to its own stage: %i, %s', (hours, notes, expected) => {
		expect(time(hours, notes)).toBe(expected);
	});

	it('never takes a drying time as the fermentation time', () => {
		expect(time(480, 'Controlled fermentation and 20 days of drying on raised beds.')).toBe(
			'About 20 days (480 hours)'
		);
		expect(time(240, 'Fermented in tanks then dried for 10 to 12 days.')).toBe(
			'About 10 days (240 hours)'
		);
		expect(
			time(480, 'Pulp remains through fermentation. Dries for up to 20 days on raised beds.')
		).toBe('About 20 days (480 hours)');
		expect(time(480, 'Fermented in tanks before 20 days in parabolic dryers.')).toBe(
			'About 20 days (480 hours)'
		);
		expect(time(48, 'Cherries rested 2 days before pulping to start initial fermentation')).toBe(
			'2 days (48 hours)'
		);
	});

	it('says about when the description gives no such time, and ignores other stages', () => {
		expect(time(36, 'Two underwater stages of 18 hours.')).toBe('About 36 hours');
		expect(time(120)).toBe('About 5 days (120 hours)');
		expect(time(18, 'Fermented in tanks; soaked for 18–24 hours.')).toBe('About 18 hours');
		expect(time(240, 'Patio-dried for 10 to 12 days.')).toBe('About 10 days (240 hours)');
	});

	it('is absent for missing or impossible values', () => {
		for (const hours of [null, 0, -3, Number.NaN]) expect(time(hours)).toBeNull();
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
				fermentation_duration_hours: 96,
				processing_notes: 'Fermented for 96 hours.'
			})
		).toBe('Natural, anaerobic, 4 days');
		expect(
			processingLine({
				processing_base_method: 'Honey',
				fermentation_type: 'Carbonic Maceration',
				fermentation_duration_hours: 72
			})
		).toBe('Honey, carbonic maceration, about 3 days');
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
