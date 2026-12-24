import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GrowerFilter from './GrowerFilter.svelte';

const { store } = vi.hoisted(() => {
	type State = { filters: Record<string, unknown>; showWholesale: boolean; wholesaleOnly: boolean };
	let current: State = { filters: {}, showWholesale: true, wholesaleOnly: false };
	const subscribers = new Set<(value: State) => void>();
	const set = (filters: Record<string, unknown>) => {
		current = { ...current, filters };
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
			setFilter: (key: string, value: unknown) => {
				const { [key]: _removed, ...others } = current.filters;
				set(value === '' ? others : { ...others, [key]: value });
			}
		}
	};
});

vi.mock('$lib/stores/filterStore', () => ({ filterStore: store }));

const GROWERS = {
	suggestions: [
		{ name: 'La Esperanza', country: 'Colombia', kinds: ['farm'], count: 4 },
		{ name: 'La Esperanza', country: 'Guatemala', kinds: ['farm', 'mill'], count: 2 },
		{ name: 'Fazenda Boa Esperança', country: 'Brazil', kinds: ['producer'], count: 1 }
	],
	unnamedCoffeeCount: 12
};
const fetchMock = vi.fn();
const answer = (growers: unknown) => ({ ok: true, json: async () => ({ growers }) });

beforeEach(() => {
	store.set({});
	fetchMock.mockReset().mockResolvedValue(answer(GROWERS));
	vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const box = () => screen.getByRole('combobox', { name: 'Farm or producer' });

describe('GrowerFilter', () => {
	it('reads the names only once the section is open, and again when another filter changes', async () => {
		const { rerender } = render(GrowerFilter, { active: false });
		expect(fetchMock).not.toHaveBeenCalled();

		await rerender({ active: true });
		await screen.findByText(/12 coffees matching your other filters name no farm or producer/);
		expect(fetchMock).toHaveBeenCalledTimes(1);

		// The name itself does not change which names are offered.
		store.setFilter('grower', { name: 'La Esperanza' });
		await rerender({ active: false });
		await rerender({ active: true });
		expect(fetchMock).toHaveBeenCalledTimes(1);

		store.setFilter('country', ['Brazil']);
		await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
		expect(fetchMock.mock.calls[1][0]).toBe('/api/catalog/filters?country=Brazil&growers=1');
	});

	it('tells the same name in two countries apart and selects one with the keyboard', async () => {
		render(GrowerFilter, { active: true });
		await fireEvent.focus(box());
		await fireEvent.input(box(), { target: { value: 'la esperanza' } });
		const options = await screen.findAllByRole('option');
		expect(options.map((option) => option.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
			'Any name containing “la esperanza”',
			expect.stringContaining('Farm · Colombia'),
			expect.stringContaining('Farm, Mill · Guatemala')
		]);

		for (let press = 0; press < 3; press += 1) {
			await fireEvent.keyDown(box(), { key: 'ArrowDown' });
		}
		expect(box()).toHaveAttribute('aria-activedescendant', options[2].id);
		await fireEvent.keyDown(box(), { key: 'Enter' });

		expect(store.filters().grower).toEqual({
			name: 'La Esperanza',
			exact: true,
			countries: ['Guatemala']
		});
		expect(screen.getByText('La Esperanza (Guatemala)')).toBeInTheDocument();
		expect(box()).toHaveAttribute('aria-expanded', 'false');

		await fireEvent.click(screen.getByRole('button', { name: 'Clear farm or producer' }));
		expect(store.filters()).toEqual({});
		expect(box()).toHaveFocus();
	});

	it('searches for text that matches no suggestion', async () => {
		render(GrowerFilter, { active: true });
		await screen.findByText(/name no farm/);
		await fireEvent.focus(box());
		await fireEvent.input(box(), { target: { value: ' smallholders ' } });
		expect(screen.getByText('No name listed here contains that text.')).toBeInTheDocument();
		await fireEvent.keyDown(box(), { key: 'Enter' });
		expect(store.filters().grower).toEqual({ name: 'smallholders' });
	});

	it('closes the suggestions on Escape before the panel sees it', async () => {
		render(GrowerFilter, { active: true });
		const panelKeydown = vi.fn();
		document.body.addEventListener('keydown', panelKeydown);
		await fireEvent.focus(box());
		await fireEvent.keyDown(box(), { key: 'Escape' });
		expect(panelKeydown).not.toHaveBeenCalled();
		expect(box()).toHaveAttribute('aria-expanded', 'false');
		await fireEvent.keyDown(box(), { key: 'Escape' });
		expect(panelKeydown).toHaveBeenCalledTimes(1);
		document.body.removeEventListener('keydown', panelKeydown);
	});

	it('says when names are unavailable and reads them again on request', async () => {
		fetchMock.mockResolvedValueOnce(answer(null));
		render(GrowerFilter, { active: true });
		expect(
			await screen.findByText(/Farm and producer names are unavailable right now/)
		).toBeInTheDocument();
		expect(box()).toBeDisabled();

		await fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
		await waitFor(() => expect(box()).toBeEnabled());
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});
});
