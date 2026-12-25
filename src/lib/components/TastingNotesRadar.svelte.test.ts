import { cleanup, render, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import TastingNotesRadar from './TastingNotesRadar.svelte';

const note = (tag: string, score: number) => ({ tag, score, color: '#8B4513' });
const scores = {
	body: note('Tea-like', 2),
	flavor: note('Blueberry jam', 5),
	acidity: note('Orange', 4),
	sweetness: note('', 4),
	fragrance_aroma: note('Floral', 3)
};
afterEach(cleanup);

describe('TastingNotesRadar', () => {
	it("draws the user's own scores when they are the only ones", async () => {
		const { container } = render(TastingNotesRadar, {
			userTastingNotes: scores,
			size: 260,
			lazy: false
		});
		await waitFor(() => expect(container.querySelectorAll('circle[data-axis]')).toHaveLength(5));
		const labels = [...container.querySelectorAll('text')];
		expect(labels.map((label) => label.textContent)).toEqual([
			'Body',
			'Flavor',
			'Acidity',
			'Sweetness',
			'Aroma'
		]);
		// Every axis label sits inside the chart's box, so none is cut off.
		for (const label of labels) {
			for (const side of ['x', 'y']) {
				expect(Number(label.getAttribute(side))).toBeGreaterThan(5);
				expect(Number(label.getAttribute(side))).toBeLessThan(255);
			}
		}
		const titles = [...container.querySelectorAll('title')].map((title) => title.textContent);
		expect(titles).toContain('Your flavor: Blueberry jam (5/5)');
		expect(titles).toContain('Your sweetness: (4/5)');
	});

	it('still draws the estimates in published Market Briefs', async () => {
		const { container } = render(TastingNotesRadar, { tastingNotes: scores, lazy: false });
		await waitFor(() => expect(container.querySelectorAll('circle[data-axis]')).toHaveLength(5));
		expect(container.querySelector('title')?.textContent).toBe('AI body: Tea-like (2/5)');
	});
});
