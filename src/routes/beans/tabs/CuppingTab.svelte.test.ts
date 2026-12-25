import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import CuppingTab from './CuppingTab.svelte';
import type { InventoryWithCatalog } from '$lib/types/component.types';

const note = (tag: string, score: number) => ({ tag, score, color: '#8B4513' });
const scores = {
	body: note('Tea-like', 2),
	flavor: note('Blueberry jam', 5),
	acidity: note('Orange', 4),
	sweetness: note('Honey', 4),
	fragrance_aroma: note('Floral', 3)
};
const bean = {
	id: 7,
	rank: 8,
	coffee_catalog: {
		source: 'burman',
		ai_tasting_notes: { body: note('Invented', 5) },
		flavor_notes: [{ code: 'lemon', label: 'Lemon', group: { code: 'citrus', label: 'Citrus' } }],
		flavor_passages: [{ segments: [{ text: 'Bright lemon', code: 'lemon' }] }]
	}
} as unknown as InventoryWithCatalog;
const props = {
	selectedBean: bean,
	role: 'member' as const,
	userTastingNotes: scores,
	canManagePortfolio: true,
	onSave: vi.fn()
};

beforeAll(() =>
	vi.stubGlobal(
		'IntersectionObserver',
		class {
			observe() {}
			unobserve() {}
			disconnect() {}
		}
	)
);
afterEach(cleanup);
const supplierNotes = () => screen.getByRole('region', { name: "Supplier's flavor notes" });

describe('CuppingTab', () => {
	it("shows the user's scores beside the supplier's notes and words, and no AI tags", () => {
		const { container } = render(CuppingTab, props);
		expect(container.querySelector('.tasting-radar')).toBeTruthy();
		expect(screen.getByText('Blueberry jam')).toBeTruthy();
		expect(within(supplierNotes()).getByText('Lemon')).toBeTruthy();
		expect(container.querySelector('blockquote')?.textContent).toContain('Bright lemon');
		expect(container.textContent).not.toMatch(/Invented|AI assessment/i);
	});

	it('draws no chart until the user has scored a cup', () => {
		const { container } = render(CuppingTab, { ...props, userTastingNotes: null });
		expect(container.querySelector('.tasting-radar')).toBeNull();
		expect(screen.getByRole('button', { name: 'Add Cupping Notes' })).toBeTruthy();
		expect(within(supplierNotes()).getByText('Lemon')).toBeTruthy();
	});

	it('keeps the supplier notes beside the form, and offers no AI starting point', async () => {
		render(CuppingTab, props);
		await fireEvent.click(screen.getByRole('button', { name: 'Edit Cupping Notes' }));
		expect(within(supplierNotes()).getByText('Lemon')).toBeTruthy();
		expect(screen.getByRole('button', { name: 'Reset to Defaults' })).toBeTruthy();
		expect(screen.queryByRole('button', { name: /AI/ })).toBeNull();
	});

	it('tells a viewer without membership who reads the words', () => {
		const { flavor_passages: _words, ...catalog } = bean.coffee_catalog as never as Record<
			string,
			unknown
		>;
		render(CuppingTab, {
			...props,
			role: 'viewer',
			canManagePortfolio: false,
			selectedBean: { ...bean, coffee_catalog: catalog } as unknown as InventoryWithCatalog
		});
		expect(within(supplierNotes()).getByText('Lemon')).toBeTruthy();
		expect(within(supplierNotes()).getByText(/Members read the supplier/)).toBeTruthy();
	});
});
