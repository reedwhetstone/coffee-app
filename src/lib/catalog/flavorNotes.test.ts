import { describe, expect, it } from 'vitest';
import {
	flavorFamilies,
	flavorNotesOf,
	flavorPassagesOf,
	readFlavorFacet,
	searchFlavorGroups,
	toggleFlavorGroup,
	toggleFlavorNote,
	type FlavorFacetGroup
} from './flavorNotes';

const note = (code: string, group: string, label = code) => ({
	code,
	label,
	group: { code: group, label: group }
});
const berry: FlavorFacetGroup = {
	code: 'berry',
	label: 'Berry',
	count: 5,
	notes: [
		{ code: 'berry', label: 'Berry', count: 1 },
		{ code: 'blueberry', label: 'Blueberry', count: 4 }
	]
};
const nuts: FlavorFacetGroup = {
	code: 'nutty',
	label: 'Nuts',
	count: 2,
	notes: [{ code: 'almond', label: 'Almond', count: 2 }]
};

describe('notes on a coffee', () => {
	it('tells "names no flavor" from "not read or not available"', () => {
		expect(flavorNotesOf({ flavor_notes: [] })).toEqual([]);
		for (const coffee of [{ flavor_notes: null }, {}, null, { flavor_notes: 'lemon' }]) {
			expect(flavorNotesOf(coffee)).toBeNull();
		}
	});

	it('never reads the old AI tags', () => {
		const coffee = { ai_tasting_notes: { flavor: { tag: 'Peach', score: 5 } } };
		expect(flavorNotesOf(coffee)).toBeNull();
		expect(flavorPassagesOf(coffee)).toEqual([]);
	});

	it('leaves out bare codes and empty sentences', () => {
		expect(flavorNotesOf({ flavor_notes: ['lemon', note('lime', 'citrus')] })).toEqual([
			note('lime', 'citrus')
		]);
		expect(
			flavorPassagesOf({ flavor_passages: [{ segments: [{ text: ' ' }] }, {}, null] })
		).toEqual([]);
	});

	it('joins related groups into a family in the order the supplier names them', () => {
		const families = flavorFamilies([
			note('lemon', 'citrus'),
			note('cocoa', 'chocolate'),
			note('blueberry', 'berry'),
			note('umami', 'new_group')
		]);
		expect(families.map(({ family, notes }) => [family.label, notes.map((n) => n.code)])).toEqual([
			['Fruit', ['lemon', 'blueberry']],
			['Chocolate, nuts and roast', ['cocoa']],
			['new_group', ['umami']]
		]);
	});
});

describe('the filter selection', () => {
	it('lets a group stand for its notes and leaves other notes alone', () => {
		const chosen = { groups: [], notes: ['berry', 'blueberry', 'almond'] };
		const whole = toggleFlavorGroup(chosen, berry, true);
		expect(whole).toEqual({ groups: ['berry'], notes: ['almond'] });
		expect(toggleFlavorGroup(whole, berry, false)).toEqual({ groups: [], notes: ['almond'] });
	});

	it('does not mistake the berry note for the berry group', () => {
		expect(toggleFlavorNote({ groups: [], notes: [] }, 'berry', true)).toEqual({
			groups: [],
			notes: ['berry']
		});
		expect(toggleFlavorNote({ groups: ['berry'], notes: ['berry'] }, 'berry', false)).toEqual({
			groups: ['berry'],
			notes: []
		});
	});

	it('finds notes, and whole groups by their own name', () => {
		expect(searchFlavorGroups([berry, nuts], ' BLUE ')).toEqual([
			{ ...berry, notes: [berry.notes[1]] }
		]);
		expect(searchFlavorGroups([berry, nuts], 'nuts')).toEqual([nuts]);
		expect(searchFlavorGroups([berry, nuts], 'umami')).toEqual([]);
	});

	it('reads the counts only when Parchment sent them', () => {
		expect(readFlavorFacet({ flavors: { groups: [berry] } })).toEqual([berry]);
		for (const body of [{}, null, { flavors: null }, { flavors: { groups: 'x' } }]) {
			expect(readFlavorFacet(body)).toBeNull();
		}
	});
});
