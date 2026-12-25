import { cleanup, render, screen, within } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import FlavorNotesPanel from './FlavorNotesPanel.svelte';

const coffee = {
	source: 'burman',
	flavor_notes: [
		{ code: 'floral', label: 'Floral', group: { code: 'floral', label: 'Floral' } },
		{ code: 'lemon', label: 'Lemon', group: { code: 'citrus', label: 'Citrus' } }
	]
};
const passages = [
	{
		field: 'cupping_notes',
		segments: [
			{ text: 'Soft ', code: null },
			{ text: 'jasmine-like florals', code: 'floral' },
			{ text: ' & <b>tea</b>.', code: null }
		]
	},
	{ field: 'description_short', segments: [{ text: 'Lemony', code: 'lemon' }] }
];

afterEach(cleanup);

describe('FlavorNotesPanel', () => {
	it('shows notes by family above each supplier sentence, matched words emphasized', () => {
		const { container } = render(FlavorNotesPanel, {
			coffee: { ...coffee, flavor_passages: passages },
			locked: false
		});
		expect(screen.getAllByRole('term').map((term) => term.textContent)).toEqual([
			'Flowers',
			'Fruit'
		]);
		const quote = container.querySelector('blockquote')!;
		// Separate sentences stay separate quotes, and supplier text is never markup.
		expect([...quote.querySelectorAll('p')].map((p) => p.textContent?.trim())).toEqual([
			'“Soft jasmine-like florals & <b>tea</b>.”',
			'“Lemony”'
		]);
		expect([...quote.querySelectorAll('strong')].map((word) => word.textContent)).toEqual([
			'jasmine-like florals',
			'Lemony'
		]);
		expect(within(container.querySelector('figure')!).getByText('Burman')).toBeTruthy();
		expect(screen.queryByText('See membership')).toBeNull();
	});

	it('shows everyone the notes and says who reads the words', () => {
		const { container } = render(FlavorNotesPanel, { coffee, locked: true });
		expect(screen.getByText('Lemon')).toBeTruthy();
		expect(container.querySelector('blockquote')).toBeNull();
		expect(screen.getByRole('link', { name: 'See membership' })).toHaveAttribute(
			'href',
			'/subscription'
		);
	});

	it('does not tell a member to subscribe when a sentence is missing', () => {
		render(FlavorNotesPanel, { coffee: { ...coffee, flavor_passages: [] }, locked: false });
		expect(screen.getByText('Lemon')).toBeTruthy();
		expect(screen.queryByText('See membership')).toBeNull();
	});

	it.each([
		['no flavor', [], "The supplier's listing does not name any flavors."],
		['not read', null, 'No flavor notes are recorded for this coffee yet.'],
		['not available', undefined, 'No flavor notes are recorded for this coffee yet.']
	])('is honest about a coffee with %s, without a membership prompt', (_state, notes, text) => {
		render(FlavorNotesPanel, { coffee: { source: 'x', flavor_notes: notes }, locked: true });
		expect(screen.getByText(text)).toBeTruthy();
		expect(screen.queryByText('See membership')).toBeNull();
	});
});
