import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const pageState = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));
vi.mock('$app/state', () => ({ page: pageState }));
import CoffeeCard from './CoffeeCard.svelte';
import CoffeeCardDetailContentHarness from './__test-fixtures__/CoffeeCardDetailContentHarness.svelte';
import type { CoffeeCatalog } from '$lib/types/component.types';

function processingRows(): Record<string, string> {
	const panel = screen.getByRole('region', { name: 'Processing' });
	return Object.fromEntries(
		within(panel)
			.queryAllByRole('term')
			.map((term) => [term.textContent ?? '', term.nextElementSibling?.textContent ?? ''])
	);
}

function createCoffee(overrides: Partial<CoffeeCatalog> = {}): CoffeeCatalog {
	return {
		id: 1,
		name: 'Process Lot',
		source: 'Example Importer',
		country: 'Colombia',
		region: 'Huila',
		continent: 'South America',
		processing: 'Washed',
		decaffeinated: false,
		decafMethod: null,
		processing_base_method: 'natural',
		fermentation_type: 'anaerobic',
		process_additives: ['fruit'],
		process_additive_detail: 'Peach co-ferment disclosed by supplier',
		fermentation_duration_hours: 72,
		drying_method: 'raised_bed',
		processing_notes: 'Extended fermentation before drying',
		processing_disclosure_level: 'high_detail',
		processing_confidence: 0.86,
		processing_evidence: { schema_version: 1 },
		processing_evidence_available: true,
		ai_description: 'A structured Colombian lot with stone fruit and panela notes.',
		ai_tasting_notes: {
			body: { tag: 'Silky', color: '#8B4513', score: 4 },
			flavor: { tag: 'Peach', color: '#D2691E', score: 5 },
			acidity: { tag: 'Bright', color: '#F9A57B', score: 4 },
			sweetness: { tag: 'Panela', color: '#a07d50', score: 4 },
			fragrance_aroma: { tag: 'Floral', color: '#dfdaca', score: 3 }
		},
		price_tiers: [
			{ min_lbs: 1, price: 8.5 },
			{ min_lbs: 10, price: 8 }
		],
		price_per_lb: 8.5,
		cost_lb: 8.5,
		wholesale: false,
		link: 'https://example.test/coffee',
		cultivar_detail: 'Caturra',
		grade: '1600 MASL',
		appearance: 'Clean screen',
		type: 'Importer',
		arrival_date: '2026-03-01',
		stocked: true,
		stocked_date: '2026-04-01',
		last_updated: '2026-04-02',
		farm_notes: 'Farm provenance disclosed.',
		roast_recs: 'City+',
		score_value: 87,
		cupping_notes: null,
		description_short: null,
		description_long: null,
		public_coffee: true,
		coffee_user: null,
		lot_size: null,
		bag_size: null,
		packaging: null,
		unstocked_date: null,
		purveyor_score: 92,
		purveyor_score_confidence: 0.93,
		purveyor_score_factors: {
			provenance_depth: 25,
			process_transparency: 25,
			freshness_availability: 20,
			pricing_comparability: 15,
			sensory_context: 7
		},
		purveyor_score_tier: 'Exceptional',
		purveyor_score_updated_at: '2026-05-06T00:00:00.000Z',
		purveyor_score_version: 'purveyor-score-v1',
		...overrides
	} as CoffeeCatalog;
}

describe('CoffeeCard flavor notes', () => {
	const note = (code: string, label: string, group: string, groupLabel: string) => ({
		code,
		label,
		group: { code: group, label: groupLabel }
	});
	const notes = [
		note('floral', 'Floral', 'floral', 'Floral'),
		note('blueberry', 'Blueberry', 'berry', 'Berry'),
		note('mandarin', 'Mandarin and tangerine', 'citrus', 'Citrus'),
		note('brown_sugar', 'Brown sugar', 'sweet', 'Sugar and vanilla')
	];

	it('names the first three on the card and says how many more there are', () => {
		render(CoffeeCard, { coffee: createCoffee({ flavor_notes: notes }) });
		const line = screen.getByRole('list', { name: 'Flavor notes' });
		expect(
			within(line)
				.getAllByRole('listitem')
				.map((item) => item.textContent?.trim())
		).toEqual(['Floral', 'Blueberry', 'Mandarin', '+1 more']);
	});

	it.each([
		['the listing names none', { flavor_notes: [] }],
		['it is not read yet', { flavor_notes: null }],
		['they did not arrive', {}]
	])('shows no line, and never the old AI tags, when %s', async (_state, fields) => {
		const { container } = render(CoffeeCard, {
			coffee: createCoffee(fields),
			initialDetailsOpen: true
		});
		expect(screen.queryByRole('list', { name: 'Flavor notes' })).toBeNull();
		await fireEvent.click(screen.getByRole('tab', { name: 'Taste & Process' }));
		expect(screen.getByRole('region', { name: 'Flavor notes' })).toBeTruthy();
		// createCoffee carries ai_tasting_notes tagged Silky, Peach, Bright and Panela.
		expect(container.textContent).not.toMatch(/Silky|Bright|Panela|\/5\)/);
		expect(container.querySelector('.tasting-radar')).toBeNull();
	});

	it('puts flavor above processing in the detail', async () => {
		render(CoffeeCard, {
			coffee: createCoffee({ flavor_notes: notes }),
			initialDetailsOpen: true
		});
		await fireEvent.click(screen.getByRole('tab', { name: 'Taste & Process' }));
		const flavor = screen.getByRole('region', { name: 'Flavor notes' });
		const processing = screen.getByRole('region', { name: 'Processing' });
		expect(
			flavor.compareDocumentPosition(processing) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		expect(within(flavor).getByText('Mandarin and tangerine')).toBeTruthy();
	});
});

describe('CoffeeCard Purveyor Score hierarchy', () => {
	it('shows sourcing essentials and Purveyor Score on the collapsed card', () => {
		render(CoffeeCard, {
			coffee: createCoffee()
		});

		expect(screen.getByText('Process Lot')).toBeTruthy();
		expect(screen.getByText('Example Importer')).toBeTruthy();
		expect(screen.getByText('$8.50/lb')).toBeTruthy();
		expect(screen.getByText('Purveyor Score')).toBeTruthy();
		expect(screen.getByText('92')).toBeTruthy();
		expect(screen.getByText(/Exceptional/)).toBeTruthy();
		expect(screen.queryByText('Provenance identified')).toBeNull();
	});

	it('shows the structured decaf fact and method beside the independent farm process', () => {
		render(CoffeeCard, {
			coffee: createCoffee({
				processing: 'Washed',
				decaffeinated: true,
				decafMethod: { code: 'swiss_water', label: 'Swiss Water' }
			})
		});

		expect(screen.getByText('Washed')).toBeTruthy();
		expect(screen.getByLabelText('Decaf · Swiss Water')).toBeTruthy();
	});

	it('does not resurrect decaf from a stale label when the structured flag is false', () => {
		render(CoffeeCard, {
			coffee: createCoffee({
				processing: 'Swiss Water Decaf',
				decaffeinated: false,
				decafMethod: null
			})
		});

		expect(screen.getByText('Swiss Water Decaf')).toBeTruthy();
		expect(screen.queryByLabelText('Decaf · Swiss Water')).toBeNull();
	});

	it('formats supplier slugs anywhere the card exposes the supplier name', async () => {
		render(CoffeeCard, {
			coffee: createCoffee({ source: 'smokin_beans' })
		});

		expect(screen.getByText('Smokin Beans')).toBeTruthy();
		expect(screen.queryByText('smokin_beans')).toBeNull();

		await fireEvent.click(screen.getByRole('button', { name: /view details for process lot/i }));

		expect(screen.getAllByText('Smokin Beans').length).toBeGreaterThan(1);
		expect(screen.getByRole('link', { name: /buy from smokin beans/i })).toBeTruthy();
	});

	it('opens a tabbed slide-out with plain listing and processing facts', async () => {
		render(CoffeeCard, {
			coffee: createCoffee(),
			showSimilarComparisonAction: true
		});

		await fireEvent.click(screen.getByRole('button', { name: /view details for process lot/i }));

		expect(screen.getByRole('dialog', { name: /process lot/i })).toBeTruthy();
		expect(screen.getByRole('tab', { name: /overview/i })).toBeTruthy();
		expect(screen.getByRole('tab', { name: /taste & process/i })).toBeTruthy();
		expect(screen.getByText('This listing includes')).toBeTruthy();
		expect(screen.getByText('Country and region')).toBeTruthy();
		expect(screen.getByText('Fermentation time')).toBeTruthy();
		expect(screen.getByText('Natural, anaerobic, about 3 days')).toBeTruthy();
		expect(screen.queryByText(/Input confidence|proof/i)).toBeNull();

		await fireEvent.click(screen.getByRole('tab', { name: /taste & process/i }));

		expect(processingRows()).toEqual({
			Method: 'Natural',
			Fermentation: 'Anaerobic',
			'Fermentation time': 'About 3 days (72 hours)',
			Drying: 'Raised Bed',
			'Added ingredients': 'Fruit'
		});
		const panel = screen.getByRole('region', { name: 'Processing' });
		expect(within(panel).getByText('Extended fermentation before drying')).toBeTruthy();
		expect(within(panel).getByText('Summarized from the Example Importer listing')).toBeTruthy();
		// Levels, confidence, evidence and the raw additive text are internal.
		expect(panel).not.toHaveTextContent(/disclos|transparen|confidence|evidence|Peach|["“”]/i);
	});

	it('shows a stored range in the same words on the Overview line and the panel', async () => {
		render(CoffeeCard, {
			coffee: createCoffee({
				fermentation_hours_min: 48,
				fermentation_hours_max: 72,
				fermentation_duration_hours: 48
			} as unknown as Partial<CoffeeCatalog>)
		});
		await fireEvent.click(screen.getByRole('button', { name: /view details for process lot/i }));
		expect(screen.getByText('Natural, anaerobic, 2 to 3 days')).toBeTruthy();
		await fireEvent.click(screen.getByRole('tab', { name: /taste & process/i }));
		expect(processingRows()['Fermentation time']).toBe('2 to 3 days (48 to 72 hours)');
	});

	describe('who sees which processing details', () => {
		/** Parchment leaves the processing fields out of the row a visitor or free account gets. */
		function publicCoffee(): CoffeeCatalog {
			const row = createCoffee({ processing: 'Natural' }) as Record<string, unknown>;
			for (const key of Object.keys(row)) {
				if (/^(processing_|process_|fermentation_|drying_)/.test(key)) delete row[key];
			}
			return row as unknown as CoffeeCatalog;
		}
		async function openProcessing(coffee: CoffeeCatalog, auth: Record<string, unknown> | null) {
			pageState.data = { auth };
			const view = render(CoffeeCard, { coffee });
			await fireEvent.click(screen.getByRole('button', { name: /view details for process lot/i }));
			const overview = screen.getByRole('dialog').textContent ?? '';
			await fireEvent.click(screen.getByRole('tab', { name: /taste & process/i }));
			return { view, overview, panel: screen.getByRole('region', { name: 'Processing' }) };
		}
		afterEach(() => {
			pageState.data = {};
		});

		it.each([
			['a visitor', null],
			['a free account', { role: 'viewer', ppiAccess: false }],
			['Parchment Intelligence without membership', { role: 'viewer', ppiAccess: true }]
		])('shows %s the method and says members see the rest', async (_who, auth) => {
			const { overview, panel } = await openProcessing(publicCoffee(), auth);

			expect(processingRows()).toEqual({ Method: 'Natural' });
			expect(panel).toHaveTextContent(
				'Members see fermentation, drying and added ingredients when the supplier states them.'
			);
			expect(within(panel).getByRole('link', { name: 'See membership' })).toHaveAttribute(
				'href',
				'/subscription'
			);
			expect(panel).not.toHaveTextContent('The supplier');
			expect(overview).toContain('Processing method');
			expect(overview).not.toMatch(/anaerobic|Fermentation time|Drying method/i);
		});

		it('shows a member everything, with no membership prompt', async () => {
			const { overview, panel } = await openProcessing(createCoffee(), { role: 'member' });

			expect(Object.keys(processingRows())).toHaveLength(5);
			expect(panel).not.toHaveTextContent('See membership');
			expect(overview).toContain('Natural, anaerobic, about 3 days');
		});

		it('does not sell membership to a member when a surface did not load the details', async () => {
			const { panel } = await openProcessing(publicCoffee(), { role: 'member' });

			expect(processingRows()).toEqual({ Method: 'Natural' });
			expect(panel).not.toHaveTextContent(/membership|The supplier/);
		});
	});

	it.each([
		['structured', 'Washed', 'The supplier gives only the method.'],
		['none', null, 'The supplier does not say how this coffee was processed.'],
		[null, 'Washed', 'Only the method is recorded for this coffee so far.'],
		[null, null, 'No processing details are recorded for this coffee yet.']
	])('with level %s and method %s says: %s', async (level, method, line) => {
		render(CoffeeCard, {
			coffee: createCoffee({
				processing: method,
				processing_base_method: null,
				fermentation_type: null,
				fermentation_duration_hours: null,
				process_additives: null,
				drying_method: null,
				processing_notes: null,
				processing_disclosure_level: level
			} as Partial<CoffeeCatalog>)
		});
		await fireEvent.click(screen.getByRole('button', { name: /view details for process lot/i }));
		await fireEvent.click(screen.getByRole('tab', { name: /taste & process/i }));

		expect(screen.getByRole('region', { name: 'Processing' })).toHaveTextContent(line);
	});

	it('shows standardized variety names beside the supplier wording, and drying names alone', async () => {
		render(CoffeeCard, {
			coffee: createCoffee({
				cultivar_detail: 'Catimor, Tipica and Pink Borbon',
				drying_method: 'dried on african beds for 21 days',
				taxonomy: {
					varieties: [{ code: 'catimor', label: 'Catimor', parent_code: null }],
					species: [],
					drying_methods: [
						{ code: 'african_bed', label: 'African beds', parent_code: 'raised_bed' }
					]
				}
			} as never)
		});

		await fireEvent.click(screen.getByRole('button', { name: /view details for process lot/i }));

		expect(screen.getByText('Variety')).toBeTruthy();
		expect(screen.getByText('Catimor')).toBeTruthy();
		expect(screen.getByText('Listed by supplier as: Catimor, Tipica and Pink Borbon')).toBeTruthy();

		await fireEvent.click(screen.getByRole('tab', { name: /taste & process/i }));

		expect(processingRows().Drying).toBe('African beds');
	});

	it('shows the supplier variety text alone when nothing is standardized', async () => {
		render(CoffeeCard, { coffee: createCoffee() });

		await fireEvent.click(screen.getByRole('button', { name: /view details for process lot/i }));

		expect(screen.getByText('Variety')).toBeTruthy();
		expect(screen.getByText('Caturra')).toBeTruthy();
		expect(screen.queryByText(/Listed by supplier as/)).toBeNull();
	});

	it('shows price history to members and Intelligence, and a teaser to everyone else', async () => {
		const fetchSpy = vi
			.spyOn(globalThis, 'fetch')
			.mockResolvedValue(
				new Response(JSON.stringify({ data: { points: [], events: [], summary: {} } }))
			);
		const openPricing = async () => {
			await fireEvent.click(screen.getByRole('button', { name: /view details for process lot/i }));
			await fireEvent.click(screen.getByRole('tab', { name: /pricing/i }));
		};

		pageState.data = { auth: { role: 'viewer', ppiAccess: false } };
		const viewer = render(CoffeeCard, { coffee: createCoffee() });
		await openPricing();
		expect(screen.getByText('Member price history')).toBeTruthy();
		expect(fetchSpy).not.toHaveBeenCalled();
		viewer.unmount();

		// Market Index and portfolio cards pass no prop; account entitlement decides.
		for (const auth of [
			{ role: 'viewer', ppiAccess: true },
			{ role: 'member', ppiAccess: false }
		]) {
			pageState.data = { auth };
			const view = render(CoffeeCard, { coffee: createCoffee() });
			await openPricing();
			expect(screen.getByLabelText('Price history')).toBeTruthy();
			view.unmount();
		}
		expect(fetchSpy).toHaveBeenCalledWith(
			expect.stringMatching(/^\/api\/catalog\/\d+\/price-history\?days=180$/),
			expect.anything()
		);

		// An explicit catalog entitlement overrides the account default.
		pageState.data = { auth: { role: 'member', ppiAccess: false } };
		render(CoffeeCard, { coffee: createCoffee(), canViewPriceHistory: false });
		await openPricing();
		expect(screen.getByText('Member price history')).toBeTruthy();
		pageState.data = {};
		fetchSpy.mockRestore();
	});

	it('keeps one detail panel open at a time and closes it on an outside press', async () => {
		render(CoffeeCard, { coffee: createCoffee({ id: 101, name: 'First Lot' }) });
		render(CoffeeCard, {
			coffee: createCoffee({ id: 102, name: 'Second Lot' })
		});

		await fireEvent.click(screen.getByRole('button', { name: /view details for first lot/i }));
		expect(screen.getByRole('dialog', { name: /first lot/i })).toBeTruthy();

		await fireEvent.click(screen.getByRole('button', { name: /view details for second lot/i }));
		expect(screen.getByRole('dialog', { name: /second lot/i })).toBeTruthy();
		expect(screen.queryByRole('dialog', { name: /first lot/i })).toBeNull();
		expect(screen.getAllByRole('dialog')).toHaveLength(1);

		// Presses inside the panel keep it open; a press on the page behind closes it.
		await new Promise((resolve) => setTimeout(resolve, 0));
		const dialog = screen.getByRole('dialog', { name: /second lot/i });
		await fireEvent.pointerDown(dialog, { button: 0 });
		expect(screen.getByRole('dialog', { name: /second lot/i })).toBeTruthy();
		await fireEvent.pointerDown(document.body, { button: 0 });
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('shows locked match copy without fetching member-only match details', async () => {
		const fetchSpy = vi.spyOn(globalThis, 'fetch');

		render(CoffeeCard, {
			coffee: createCoffee(),
			showSimilarComparisonAction: true,
			canUseBeanMatching: false
		});

		await fireEvent.click(screen.getByRole('button', { name: /unlock matches/i }));

		expect(screen.getByText('Unlock similar coffee matches')).toBeTruthy();
		expect(fetchSpy).not.toHaveBeenCalled();

		fetchSpy.mockRestore();
	});

	it('keeps compact cards tight while preserving the score language', () => {
		render(CoffeeCard, {
			coffee: createCoffee({ purveyor_score: 71, purveyor_score_tier: 'Strong' }),
			compact: true
		});

		expect(screen.getByText('Purveyor Score')).toBeTruthy();
		expect(screen.getByText('71')).toBeTruthy();
		expect(screen.getByText(/Strong/)).toBeTruthy();
	});

	it('preserves wholesale visibility on catalog links for wholesale lots', () => {
		render(CoffeeCard, {
			coffee: createCoffee({ id: 42, wholesale: true }),
			showCatalogLink: true,
			initialDetailsOpen: true
		});

		expect(screen.getByRole('link', { name: /view in catalog/i }).getAttribute('href')).toBe(
			'/catalog?coffee=42&showWholesale=true'
		);
	});

	it('keeps standard catalog links unchanged for non-wholesale lots', () => {
		render(CoffeeCard, {
			coffee: createCoffee({ id: 43, wholesale: false }),
			showCatalogLink: true,
			initialDetailsOpen: true
		});

		expect(screen.getByRole('link', { name: /view in catalog/i }).getAttribute('href')).toBe(
			'/catalog?coffee=43'
		);
	});

	it('offers adding the coffee to the portfolio only when the surface allows it', () => {
		const { unmount } = render(CoffeeCard, {
			coffee: createCoffee({ id: 44 }),
			initialDetailsOpen: true,
			addToPortfolioHref: '/beans?modal=new&catalog_id=44'
		});

		expect(screen.getByRole('link', { name: /add to portfolio/i }).getAttribute('href')).toBe(
			'/beans?modal=new&catalog_id=44'
		);
		unmount();

		render(CoffeeCard, {
			coffee: createCoffee({ id: 44 }),
			initialDetailsOpen: true
		});
		expect(screen.queryByRole('link', { name: /add to portfolio/i })).toBeNull();
	});

	it('groups adding to the portfolio and tracking the lot as quiet actions in the detail header', async () => {
		const onToggleTrack = vi.fn();
		render(CoffeeCard, {
			coffee: createCoffee({ id: 45 }),
			initialDetailsOpen: true,
			addToPortfolioHref: '/beans?modal=new&catalog_id=45',
			onToggleTrack
		});

		const dialog = screen.getByRole('dialog');
		const add = within(dialog).getByRole('link', { name: /add to portfolio/i });
		const track = within(dialog).getByRole('button', { name: 'Track lot' });
		expect(add.parentElement).toBe(track.parentElement);
		expect(track).toHaveAttribute('aria-pressed', 'false');
		expect(within(dialog).queryByText('Not on your watchlist')).toBeNull();

		await fireEvent.click(track);
		expect(onToggleTrack).toHaveBeenCalledWith(45);
	});

	it('keeps the mobile detail sheet below app chrome with a persistent close action', async () => {
		const onDetailClose = vi.fn();
		const longName =
			'Exceptional Limited Release Anaerobic Natural Coffee With An Intentionally Long Catalog Name';

		render(CoffeeCard, {
			coffee: createCoffee({ name: longName }),
			initialDetailsOpen: true,
			detailCloseLabel: 'Back to map',
			onDetailClose
		});

		const panel = screen.getByRole('dialog', { name: longName });
		const detailLayer = panel.closest('[data-coffee-detail-layer]');
		const title = screen.getByRole('heading', { name: longName, level: 2 });
		const closeButton = screen.getByRole('button', { name: 'Back to map' });
		const scrollRegion = panel.querySelector('[data-coffee-detail-scroll-region]');

		expect(detailLayer).toHaveClass('fixed', 'inset-0', 'z-[70]', 'items-end');
		expect(panel).toHaveClass(
			'h-[calc(100dvh-4.5rem)]',
			'max-h-[calc(100dvh-4.5rem)]',
			'rounded-t-2xl',
			'md:h-[100dvh]',
			'md:max-h-[100dvh]',
			'md:rounded-none'
		);
		expect(panel.classList.contains('max-w-full')).toBe(true);
		expect(title.classList.contains('break-words')).toBe(true);
		expect(title.parentElement?.classList.contains('min-w-0')).toBe(true);
		expect(closeButton.classList.contains('min-h-11')).toBe(true);
		expect(closeButton.classList.contains('shrink-0')).toBe(true);
		expect(scrollRegion?.classList.contains('min-h-0')).toBe(true);
		expect(scrollRegion?.classList.contains('flex-1')).toBe(true);
		expect(scrollRegion?.classList.contains('overscroll-contain')).toBe(true);

		await fireEvent.click(closeButton);

		expect(onDetailClose).toHaveBeenCalledTimes(1);
		expect(screen.queryByRole('complementary', { name: longName })).toBeNull();
	});

	it('closes the detail sheet when Escape is pressed after focus leaves the panel', async () => {
		const name = 'Focus-leaving coffee';
		render(CoffeeCard, {
			coffee: createCoffee({ name }),
			initialDetailsOpen: true
		});

		const panel = screen.getByRole('dialog', { name });
		await fireEvent.keyDown(window, { key: 'Escape' });

		expect(panel).not.toBeInTheDocument();
	});

	it('renders page-specific detail content inside the canonical pop-out shell', async () => {
		render(CoffeeCardDetailContentHarness, {
			coffee: createCoffee()
		});

		await fireEvent.click(screen.getByRole('button', { name: /view details for process lot/i }));

		expect(screen.getByRole('dialog', { name: /process lot/i })).toBeTruthy();
		expect(screen.getByRole('region', { name: /portfolio detail/i })).toBeTruthy();
		expect(screen.getByText('Portfolio roast history')).toBeTruthy();
		expect(screen.queryByRole('tab', { name: /overview/i })).toBeNull();
	});
});

describe('catalog summary detail hydration', () => {
	it('does not fetch collapsed cards, then hydrates a full detail once on demand', async () => {
		const summary = {
			...createCoffee(),
			summarySignals: {
				farmNotes: true,
				roastRecommendations: true,
				descriptions: true,
				cuppingNotes: true
			}
		};
		const loadDetails = vi
			.fn()
			.mockResolvedValue(createCoffee({ ai_description: 'Full demand-loaded detail' }));
		render(CoffeeCard, { coffee: summary, loadDetails });
		expect(loadDetails).not.toHaveBeenCalled();
		await fireEvent.click(screen.getByRole('button', { name: /view details for process lot/i }));
		expect(await screen.findAllByText('Full demand-loaded detail')).not.toHaveLength(0);
		expect(loadDetails).toHaveBeenCalledTimes(1);
		await fireEvent.click(screen.getByRole('button', { name: 'Close' }));
		await fireEvent.click(screen.getByRole('button', { name: /view details for process lot/i }));
		expect(loadDetails).toHaveBeenCalledTimes(1);
	});
	it('starts loading the detail when the pointer rests on the card, so opening does not wait', async () => {
		vi.useFakeTimers();
		try {
			const summary = {
				...createCoffee(),
				summarySignals: {
					farmNotes: true,
					roastRecommendations: true,
					descriptions: true,
					cuppingNotes: true
				}
			};
			const loadDetails = vi
				.fn()
				.mockResolvedValue(createCoffee({ ai_description: 'Full demand-loaded detail' }));
			render(CoffeeCard, { coffee: summary, loadDetails });
			const opener = screen.getByRole('button', { name: /view details for process lot/i });

			// Passing over the card is not enough.
			await fireEvent.pointerEnter(opener, { pointerType: 'mouse' });
			await vi.advanceTimersByTimeAsync(60);
			await fireEvent.pointerLeave(opener, { pointerType: 'mouse' });
			await vi.advanceTimersByTimeAsync(500);
			expect(loadDetails).not.toHaveBeenCalled();

			// A touch opens the panel with the same tap, so it does not load early.
			await fireEvent.pointerEnter(opener, { pointerType: 'touch' });
			await vi.advanceTimersByTimeAsync(500);
			expect(loadDetails).not.toHaveBeenCalled();

			await fireEvent.pointerEnter(opener, { pointerType: 'mouse' });
			await vi.advanceTimersByTimeAsync(150);
			expect(loadDetails).toHaveBeenCalledTimes(1);
			// The card keeps showing the listing row until the panel is opened.
			expect(screen.queryByText('Full demand-loaded detail')).toBeNull();

			await fireEvent.click(opener);
			await vi.advanceTimersByTimeAsync(0);
			expect(screen.getAllByText('Full demand-loaded detail')).not.toHaveLength(0);
			expect(loadDetails).toHaveBeenCalledTimes(1);
		} finally {
			vi.useRealTimers();
		}
	});
	it('loads initial deep links, exposes retry on failure, and leaves the card usable', async () => {
		const summary = {
			...createCoffee(),
			summarySignals: {
				farmNotes: false,
				roastRecommendations: false,
				descriptions: false,
				cuppingNotes: false
			}
		};
		const loadDetails = vi
			.fn()
			.mockRejectedValueOnce(new Error('offline'))
			.mockResolvedValue(createCoffee({ ai_description: 'Recovered details' }));
		render(CoffeeCard, {
			coffee: summary,
			loadDetails,
			initialDetailsOpen: true
		});
		expect(await screen.findByRole('alert')).toHaveTextContent(
			'Coffee details could not be loaded.'
		);
		await fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
		expect(await screen.findAllByText('Recovered details')).not.toHaveLength(0);
		expect(loadDetails).toHaveBeenCalledTimes(2);
	});
	it('cancels an unfinished request on close instead of applying late details', async () => {
		let signal: AbortSignal | undefined;
		const loadDetails = vi.fn((value: AbortSignal) => {
			signal = value;
			return new Promise<CoffeeCatalog>(() => {});
		});
		render(CoffeeCard, {
			coffee: {
				...createCoffee(),
				summarySignals: {
					farmNotes: false,
					roastRecommendations: false,
					descriptions: false,
					cuppingNotes: false
				}
			},
			loadDetails,
			initialDetailsOpen: true
		});
		expect(await screen.findByRole('status')).toHaveTextContent('Loading coffee details');
		await fireEvent.click(screen.getByRole('button', { name: 'Close' }));
		expect(signal?.aborted).toBe(true);
	});

	it('draws a labeled action link in the action row without opening the panel', async () => {
		const onDetailOpen = vi.fn();
		render(CoffeeCard, {
			coffee: createCoffee({ id: 7, name: 'Ethiopia Guji' }),
			onDetailOpen,
			cardAction: {
				label: 'Roast',
				href: '/roast?modal=new&beanId=7&beanName=Ethiopia%20Guji',
				ariaLabel: 'Roast Ethiopia Guji'
			}
		});

		const action = screen.getByRole('link', { name: 'Roast Ethiopia Guji' });
		expect(action.textContent?.trim()).toBe('Roast');
		expect(action.getAttribute('href')).toBe('/roast?modal=new&beanId=7&beanName=Ethiopia%20Guji');

		await fireEvent.click(action);
		expect(onDetailOpen).not.toHaveBeenCalled();
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('draws no action link unless one is given', () => {
		render(CoffeeCard, { coffee: createCoffee() });

		expect(screen.queryByRole('link', { name: /Roast/ })).toBeNull();
	});

	it('follows an owner that keeps the open state, and reports only what the reader did', async () => {
		const onDetailOpen = vi.fn();
		const onDetailClose = vi.fn();
		const props = {
			coffee: createCoffee({ id: 7, name: 'Ethiopia Guji' }),
			onDetailOpen,
			onDetailClose
		};
		const view = render(CoffeeCard, { ...props, open: false });
		expect(screen.queryByRole('dialog')).toBeNull();

		// The owner opens and closes it, as a link, Back, or Forward would.
		await view.rerender({ ...props, open: true });
		expect(await screen.findByRole('dialog')).toBeTruthy();
		await view.rerender({ ...props, open: false });
		expect(screen.queryByRole('dialog')).toBeNull();
		expect(onDetailOpen).not.toHaveBeenCalled();
		expect(onDetailClose).not.toHaveBeenCalled();

		// The reader opens and closes it.
		await fireEvent.click(screen.getByRole('button', { name: 'View details for Ethiopia Guji' }));
		expect(onDetailOpen).toHaveBeenCalledTimes(1);
		await view.rerender({ ...props, open: true });
		await fireEvent.click(screen.getByRole('button', { name: 'Close' }));
		expect(onDetailClose).toHaveBeenCalledTimes(1);
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('opens at once when its owner says it is open on arrival', () => {
		render(CoffeeCard, { coffee: createCoffee(), open: true });

		expect(screen.getByRole('dialog')).toBeTruthy();
	});
});

it('recalculates coffee cost at quantity breaks without falling back below minimum', async () => {
	render(CoffeeCard, {
		coffee: createCoffee({
			price_tiers: [
				{ min_lbs: 5, price: 8.5 },
				{ min_lbs: 10, price: 6 }
			]
		})
	});
	await fireEvent.click(screen.getByRole('button', { name: /view details for process lot/i }));
	await fireEvent.click(screen.getByRole('tab', { name: /pricing/i }));
	const pounds = screen.getByLabelText('Order weight (lb)');
	expect(screen.getByText('$10.00')).toBeTruthy();
	await fireEvent.input(pounds, { target: { value: '4' } });
	expect(screen.getByText('Minimum order: 5 lb.')).toBeTruthy();
	expect(screen.queryByText('$10.00')).toBeNull();
	await fireEvent.input(pounds, { target: { value: '10' } });
	await fireEvent.input(screen.getByLabelText('Shipping ($)'), { target: { value: '8' } });
	expect(screen.getByText('$8.00')).toBeTruthy();
	expect(screen.getByText('66.7%')).toBeTruthy();
});
