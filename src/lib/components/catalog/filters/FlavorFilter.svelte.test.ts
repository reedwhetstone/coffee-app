import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FlavorFilter from './FlavorFilter.svelte';

const { store } = vi.hoisted(() => {
	type State = Record<string, unknown> & { filters: Record<string, unknown> };
	let current: State = { filters: {} };
	const subscribers = new Set<(value: State) => void>();
	const set = (next: Partial<State>) => {
		current = { ...current, ...next };
		for (const callback of subscribers) callback(current);
	};
	return {
		store: {
			subscribe(callback: (value: State) => void) {
				subscribers.add(callback);
				callback(current);
				return () => subscribers.delete(callback);
			},
			set,
			filters: () => current.filters,
			setFilters: (changes: Record<string, unknown>) =>
				set({ filters: { ...current.filters, ...changes } })
		}
	};
});
vi.mock('$lib/stores/filterStore', () => ({ filterStore: store }));

const groups = [
	{
		code: 'berry',
		label: 'Berry',
		count: 5,
		notes: [
			{ code: 'berry', label: 'Berry', count: 1 },
			{ code: 'blueberry', label: 'Blueberry', count: 4 },
			{ code: 'currant', label: 'Currant', count: 0 }
		]
	},
	{
		code: 'citrus',
		label: 'Citrus',
		count: 1200,
		notes: [{ code: 'lemon', label: 'Lemon', count: 198 }]
	}
];
beforeEach(() => store.set({ filters: {}, flavorGroups: groups, optionsStatus: 'ready' }));
afterEach(cleanup);

const box = (name: RegExp) => screen.getByRole<HTMLInputElement>('checkbox', { name });

describe('FlavorFilter', () => {
	it('opens a group into its notes, with counts, and selects a note on its own', async () => {
		render(FlavorFilter);
		expect(screen.queryByRole('checkbox', { name: /Blueberry/ })).toBeNull();
		expect(box(/^Citrus 1,200$/)).toBeEnabled();

		await fireEvent.click(screen.getByRole('button', { name: 'Show Berry notes' }));
		expect(box(/^Currant 0$/)).toBeDisabled();
		await fireEvent.click(box(/^Berry \(general\) 1$/));
		expect(store.filters()).toEqual({ flavor_group: [], flavor_note: ['berry'] });
		expect(box(/^Berry 5$/).checked).toBe(false);
		expect(box(/^Berry 5$/).indeterminate).toBe(true);
	});

	it('selects a whole group, which includes its notes, next to a note of another group', async () => {
		store.set({ filters: { flavor_note: ['blueberry', 'lemon'] } });
		render(FlavorFilter);
		await fireEvent.click(box(/^Berry 5$/));
		expect(store.filters()).toEqual({ flavor_group: ['berry'], flavor_note: ['lemon'] });
		expect(box(/^Lemon/).checked).toBe(true);

		await fireEvent.click(screen.getByRole('button', { name: 'Show Berry notes' }));
		expect(box(/^Blueberry/).checked).toBe(true);
		expect(box(/^Blueberry/)).toBeDisabled();

		await fireEvent.click(screen.getByRole('button', { name: 'Clear 2' }));
		expect(store.filters()).toEqual({ flavor_group: [], flavor_note: [] });
	});

	it('finds a note without opening its group', async () => {
		render(FlavorFilter);
		const search = screen.getByRole('searchbox', { name: 'Flavor notes' });
		await fireEvent.input(search, { target: { value: 'blue' } });
		const list = screen.getByRole('list', { name: 'Flavor notes' });
		expect(
			within(list)
				.getAllByRole('checkbox')
				.map((option) => option.closest('label')?.textContent?.trim().replace(/\s+/g, ' '))
		).toEqual(['Berry 5', 'Blueberry 4']);
		await fireEvent.click(box(/^Blueberry/));
		expect(store.filters()).toMatchObject({ flavor_note: ['blueberry'] });

		await fireEvent.input(search, { target: { value: 'umami' } });
		expect(screen.getByText('No flavor note by that name.')).toBeTruthy();
	});

	it('says so when the notes are unavailable', () => {
		store.set({ flavorGroups: null, optionsStatus: 'ready' });
		render(FlavorFilter);
		expect(screen.getByText('Flavor notes are unavailable right now.')).toBeTruthy();
		expect(screen.queryByRole('searchbox')).toBeNull();
	});
});
