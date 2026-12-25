import { render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import AnalyticsPage from './+page.svelte';
import type { PageData } from './$types';
import type {
	AnalyticsCharts,
	AnalyticsCoverage,
	AnalyticsMemberData,
	AnalyticsWatchlistData,
	AnalyticsPreview
} from './+page.server';
import type { MarketIndexInsights } from '$lib/types/marketIndex.types';
import { pageChatContext } from '$lib/stores/pageContextStore.svelte';
import { getAnalyticsSectionLinks } from '$lib/components/layout/appNavigation';

const {
	goto,
	loadPublicTrendAnalyticsModule,
	loadPublicAnalyticsModules,
	loadMemberAnalyticsModules,
	loadSupplierAnalyticsModules
} = vi.hoisted(() => ({
	goto: vi.fn(),
	loadPublicTrendAnalyticsModule: vi.fn(),
	loadPublicAnalyticsModules: vi.fn(),
	loadMemberAnalyticsModules: vi.fn(),
	loadSupplierAnalyticsModules: vi.fn()
}));

vi.mock('$app/navigation', () => ({ goto }));
vi.mock('./deferredModules', () => ({
	loadPublicTrendAnalyticsModule,
	loadPublicAnalyticsModules,
	loadMemberAnalyticsModules,
	loadSupplierAnalyticsModules
}));

type DeferredPromise<T> = {
	promise: Promise<T>;
	resolve: (value: T) => void;
	reject: (reason?: unknown) => void;
};

function deferred<T>(): DeferredPromise<T> {
	let resolve!: (value: T) => void;
	let reject!: (reason?: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

async function loadStubComponent() {
	const module = await import('./__test-fixtures__/AnalyticsStub.svelte');
	return module.default;
}

async function buildPublicModules() {
	const component = await loadStubComponent();
	return {
		OriginLineChartComponent: component,
		OriginBarChartComponent: component,
		ProcessDonutChartComponent: component
	};
}

async function buildPublicTrendModule() {
	const component = await loadStubComponent();
	return {
		OriginLineChartComponent: component
	};
}

async function buildMemberModules() {
	const component = await loadStubComponent();
	return { PriceTierChartComponent: component };
}

async function buildSupplierModules() {
	const component = await loadStubComponent();
	return {
		SupplierComparisonTableComponent: component,
		SupplierHealthTableComponent: component
	};
}

function createBaseline() {
	return {
		stats: {
			totalBeansTracked: 120,
			stockedRetailBeans: 84,
			stockedWholesaleBeans: 18,
			stockedRetailOrigins: 5,
			stockedWholesaleOrigins: 2,
			stockedOrigins: 6,
			stockedRetailSuppliers: 3,
			stockedWholesaleSuppliers: 1,
			stockedSuppliers: 4,
			totalSuppliers: 12,
			originsCount: 7,
			lastUpdated: '2026-04-08'
		},
		snapshots: [
			{
				snapshot_date: '2026-04-08',
				origin: 'Colombia',
				process: 'Washed',
				price_avg: 4.2,
				price_median: 4.1,
				price_min: 3.8,
				price_max: 4.5,
				price_p25: 4,
				price_p75: 4.3,
				price_stdev: 0.2,
				supplier_count: 4,
				sample_size: 9,
				wholesale_only: false,
				aggregation_tier: 1
			},
			{
				snapshot_date: '2026-04-08',
				origin: 'Colombia',
				process: 'Washed',
				price_avg: 3.6,
				price_median: 3.5,
				price_min: 3.3,
				price_max: 3.9,
				price_p25: 3.4,
				price_p75: 3.7,
				price_stdev: 0.15,
				supplier_count: 3,
				sample_size: 7,
				wholesale_only: true,
				aggregation_tier: 1
			}
		],
		processDistribution: [{ name: 'Washed', count: 9, wholesale: false }],
		originRangeData: [
			{
				origin: 'Colombia',
				market_scope: 'retail',
				price_min: 3.8,
				price_max: 4.5,
				price_avg: 4.2,
				price_median: 4.1,
				price_q1: 4,
				price_q3: 4.3,
				sample_size: 9,
				supplier_count: 4
			}
		],
		movementCounts: {
			available: true,
			arrivals: {
				sevenDay: { retail: 1, wholesale: 0 },
				thirtyDay: { retail: 2, wholesale: 0 }
			},
			delistings: {
				sevenDay: { retail: 1, wholesale: 0 },
				thirtyDay: { retail: 2, wholesale: 0 }
			}
		},
		recentArrivals: [
			{
				name: 'Fresh Ethiopia',
				country: 'Ethiopia',
				processing: 'Natural',
				price_per_lb: 4.8,
				source: 'Cafe Imports',
				stocked_date: '2026-04-07',
				wholesale: false
			},
			{
				name: 'Older Arrival',
				country: 'Kenya',
				processing: 'Washed',
				price_per_lb: 5.1,
				source: 'Royal Coffee',
				stocked_date: '2026-03-15',
				wholesale: false
			}
		],
		recentDelistings: [
			{
				name: 'Recently Gone',
				country: 'Guatemala',
				processing: 'Washed',
				price_per_lb: 4.2,
				source: 'Atlas',
				unstocked_date: '2026-04-06',
				wholesale: false
			},
			{
				name: 'Older Gone',
				country: 'Brazil',
				processing: 'Natural',
				price_per_lb: 3.9,
				source: 'Red Fox',
				unstocked_date: '2026-03-12',
				wholesale: false
			}
		],
		comparisonBeans: [
			{
				name: 'Colombia Huila',
				country: 'Colombia',
				processing: 'Washed',
				price_per_lb: 4.25,
				source: 'Atlas',
				wholesale: false,
				bag_size: null
			}
		],
		supplierPriceRanges: [
			{
				source: 'Atlas',
				market: 'retail',
				count: 1,
				min: 4.25,
				median: 4.25,
				max: 4.25
			}
		],
		supplierHealth: [
			{
				source: 'Atlas Coffee',
				stockedCount: 15,
				origins: 6,
				avgCostLb: 4.15,
				minCostLb: 3.75,
				maxCostLb: 4.8,
				wholesaleCount: 4,
				retailCount: 11
			}
		],
		trackedLots: [],
		marketInsights: {
			valueSignals: null,
			signalsSummary: null,
			signalsAsOf: null,
			moveStats: null,
			metadataProcessSeries: null,
			metadataDisclosureSeries: null,
			metadataPurveyorScoreSeries: null,
			metadataPurveyorScoreTierSeries: null
		}
	};
}

function createData(overrides: Record<string, unknown> = {}): PageData {
	const {
		session = null,
		isParchmentIntelligence = false,
		role = 'viewer',
		analyticsPreview,
		analyticsInsights,
		analyticsCoverage,
		analyticsCharts,
		analyticsWatchlist,
		analyticsMember,
		...flatOverrides
	} = overrides as {
		session?: unknown;
		isParchmentIntelligence?: boolean;
		role?: string;
		analyticsPreview?: AnalyticsPreview;
		analyticsInsights?: Promise<MarketIndexInsights>;
		analyticsCoverage?: Promise<AnalyticsCoverage>;
		analyticsCharts?: Promise<AnalyticsCharts>;
		analyticsWatchlist?: Promise<AnalyticsWatchlistData>;
		analyticsMember?: Promise<AnalyticsMemberData>;
	} & Record<string, unknown>;

	const base = { ...createBaseline(), ...flatOverrides } as ReturnType<typeof createBaseline>;

	const preview: AnalyticsPreview = analyticsPreview ?? {
		stats: base.stats,
		marketSummary: {
			retail_median_7d_change: null,
			retail_median_30d_change: null,
			supply_7d_change: null,
			supply_30d_change: null
		}
	};

	return {
		auth: {
			isSignedIn: Boolean(session),
			user: session ? { id: 'user-1', email: 'user@example.com' } : null,
			role,
			ppiAccess: isParchmentIntelligence
		},
		isParchmentIntelligence,
		analyticsPreview: preview,
		analyticsCoverage:
			analyticsCoverage ??
			Promise.resolve({
				stats: base.stats,
				movementCounts: base.movementCounts
			} as AnalyticsCoverage),
		analyticsInsights: analyticsInsights ?? Promise.resolve(base.marketInsights),
		analyticsCharts:
			analyticsCharts ??
			Promise.resolve({
				snapshots: base.snapshots,
				processDistribution: base.processDistribution,
				originRangeData: base.originRangeData
			} as AnalyticsCharts),
		analyticsWatchlist:
			analyticsWatchlist ??
			Promise.resolve({
				trackedLots: base.trackedLots
			}),
		analyticsMember:
			analyticsMember ??
			Promise.resolve({
				recentArrivals: base.recentArrivals,
				recentDelistings: base.recentDelistings,
				comparisonBeans: base.comparisonBeans,
				supplierPriceRanges: base.supplierPriceRanges,
				supplierHealth: base.supplierHealth,
				trackedLots: base.trackedLots
			} as AnalyticsMemberData)
	} as unknown as PageData;
}

function createSession() {
	return { user: { id: 'user-1' } };
}

function expectPromptLine(prompt: string | null, line: string) {
	expect(prompt).toContain(line);
}

beforeEach(() => {
	vi.clearAllMocks();
	vi.spyOn(Date, 'now').mockReturnValue(new Date('2026-04-09T12:00:00.000Z').getTime());
	loadPublicTrendAnalyticsModule.mockImplementation(buildPublicTrendModule);
	loadPublicAnalyticsModules.mockImplementation(buildPublicModules);
	loadMemberAnalyticsModules.mockImplementation(buildMemberModules);
	loadSupplierAnalyticsModules.mockImplementation(buildSupplierModules);
});

afterEach(() => {
	pageChatContext.clear();
	vi.restoreAllMocks();
});

describe('analytics page loading experience', () => {
	it('renders the preview market read while streamed datasets are still pending', async () => {
		const coverage = deferred<AnalyticsCoverage>();
		const charts = deferred<AnalyticsCharts>();
		const member = deferred<AnalyticsMemberData>();
		const baseline = createBaseline();

		const { container } = render(AnalyticsPage, {
			data: createData({
				analyticsCoverage: coverage.promise,
				analyticsCharts: charts.promise,
				analyticsMember: member.promise
			})
		});

		// Preview-backed hero renders immediately with loading-aware phrasing —
		// never "unavailable" claims for data that is still streaming.
		await waitFor(() => {
			expect(screen.getByText(/movement and coverage counts are streaming in/i)).toBeTruthy();
		});
		expect(screen.getByText(/price movement is still loading/i)).toBeTruthy();
		expect(screen.queryByText(/movement data is unavailable/i)).toBeNull();
		expect(screen.getByLabelText('Loading market signals')).toBeTruthy();
		expect(screen.queryByLabelText('Market KPI strip')).toBeNull();
		expect(container.querySelector('[aria-label="Loading Market Index"]')).toBeTruthy();
		expect(screen.queryByText('Unlock the full market map.')).toBeNull();
		expect(pageChatContext.current).toBeNull();

		coverage.resolve({ stats: baseline.stats, movementCounts: baseline.movementCounts });
		charts.resolve({
			snapshots: baseline.snapshots,
			processDistribution: baseline.processDistribution,
			originRangeData: baseline.originRangeData
		} as AnalyticsCharts);
		member.resolve({
			recentArrivals: [],
			recentDelistings: [],
			comparisonBeans: [],
			supplierPriceRanges: [],
			supplierHealth: [],
			trackedLots: []
		});

		await waitFor(() => {
			expect(screen.getByLabelText('Market KPI strip')).toBeTruthy();
		});
		expect(screen.getByText('Unlock the full market map.')).toBeTruthy();
		expect(screen.queryByLabelText('Loading market signals')).toBeNull();
		expect(container.querySelector('[aria-label="Loading Market Index"]')).toBeNull();
		expect(pageChatContext.current?.summary).toContain('84 stocked listings');
	});

	it('makes no price claim until movement significance loads', async () => {
		const insights = deferred<MarketIndexInsights>();
		const baseline = createBaseline();

		render(AnalyticsPage, { data: createData({ analyticsInsights: insights.promise }) });

		// Coverage resolves with balanced movement, but significance stats have not
		// arrived, so the read describes supply only and makes no price call.
		await waitFor(() => {
			expect(
				screen.getByText(
					'Retail arrivals and delistings roughly offset (1 in, 1 out) in the 7-day window; price significance is still loading.'
				)
			).toBeTruthy();
		});
		expect(screen.queryByText(/prices stayed within normal variance/i)).toBeNull();
		expect(screen.queryByText(/No significant retail move/)).toBeNull();

		insights.resolve({
			...baseline.marketInsights,
			moveStats: [
				{
					segment: { origin: null, process: null, market: 'retail' },
					window: '7d',
					latestMovePct: -4.9,
					baselineMeanMovePct: 0.2,
					baselineStddev: 1.1,
					zScore: -4.6,
					movePercentile: 2,
					weeksSinceLargerMove: 12,
					classification: 'notable',
					matchedLotMovePct: -4.1,
					matchedLotCount: 40,
					moveDriver: 'repricing',
					sampleSize: 84,
					supplierCount: 12,
					availableBaselineWeeks: 20,
					note: null
				}
			]
		} as MarketIndexInsights);

		await waitFor(() => {
			expect(
				screen.getByText(
					'Retail prices fell −4.9% over the 7-day window, the largest move in 12 weeks.'
				)
			).toBeTruthy();
		});
		expect(
			screen.getByText(/the 40 lots listed throughout the window moved −4\.1% like-for-like\./)
		).toBeTruthy();
	});

	it('reads price like-for-like from matched lots, not the raw index move', async () => {
		const baseline = createBaseline();
		const moveStat = {
			segment: { origin: null, process: null, market: 'retail' as const },
			window: '7d' as const,
			latestMovePct: 5,
			baselineMeanMovePct: 0.2,
			baselineStddev: 1.1,
			zScore: 4.3,
			movePercentile: 98,
			weeksSinceLargerMove: 12,
			classification: 'notable' as const,
			matchedLotMovePct: 0,
			matchedLotCount: 40,
			moveDriver: 'mix_shift' as const,
			sampleSize: 84,
			supplierCount: 12,
			availableBaselineWeeks: 20,
			note: null
		};

		const { unmount } = render(AnalyticsPage, {
			data: createData({
				marketInsights: { ...baseline.marketInsights, moveStats: [moveStat] }
			})
		});

		// A +5% raw move from catalog turnover with no matched-lot change reads flat
		// like-for-like, not as a repricing of the listed lots.
		await waitFor(() => {
			expect(
				screen.getByText(/the 40 lots listed throughout the window held flat like-for-like\./)
			).toBeTruthy();
		});
		unmount();

		// Too few matched lots: no like-for-like claim; the listed-price read stays
		// labeled as including arrivals and delistings.
		render(AnalyticsPage, {
			data: createData({
				marketInsights: {
					...baseline.marketInsights,
					moveStats: [
						{
							...moveStat,
							matchedLotMovePct: 1.2,
							matchedLotCount: 3,
							moveDriver: 'insufficient_overlap'
						}
					]
				}
			})
		});
		await waitFor(() => {
			expect(screen.getByText(/listings are in scope; /)).toBeTruthy();
		});
		expect(screen.queryByText(/like-for-like/)).toBeNull();
		expect(
			screen.getByText(
				/listings are in scope; (the average listed price (was flat|moved .+), including lots that arrived or left|price movement (is still loading|is unavailable right now|needs another day of data))\./
			)
		).toBeTruthy();
	});

	it('renders the market read on the server-seeded coverage without a loading line', () => {
		const baseline = createBaseline();
		const data = createData({
			analyticsCoverage: new Promise(() => {}),
			analyticsInsights: new Promise(() => {})
		}) as PageData & { analyticsCoverageInitial: AnalyticsCoverage };
		data.analyticsCoverageInitial = {
			stats: baseline.stats,
			movementCounts: baseline.movementCounts
		} as AnalyticsCoverage;

		render(AnalyticsPage, { data });

		expect(screen.queryByText(/movement and coverage signals are streaming next/i)).toBeNull();
		expect(
			screen.getByText(
				/^Retail arrivals and delistings roughly offset \(1 in, 1 out\) in the 7-day window; price significance is still loading\.$/
			)
		).toBeTruthy();
	});

	it('renders chart sections without waiting for the member stream', async () => {
		const member = deferred<AnalyticsMemberData>();
		const baseline = createBaseline();

		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				isParchmentIntelligence: true,
				analyticsMember: member.promise
			})
		});

		// Chart-backed sections render as soon as the charts stream settles...
		await waitFor(() => {
			expect(screen.getAllByText('Origin price trends').length).toBeGreaterThan(0);
		});
		// ...while member-backed panels wait on their own loading state instead
		// of showing misleading empty supplier/movement evidence.
		expect(screen.getByLabelText('Loading member market evidence')).toBeTruthy();
		expect(screen.queryByText('Fresh Ethiopia')).toBeNull();

		member.resolve({
			recentArrivals: baseline.recentArrivals,
			recentDelistings: baseline.recentDelistings,
			comparisonBeans: baseline.comparisonBeans,
			supplierPriceRanges: baseline.supplierPriceRanges,
			supplierHealth: baseline.supplierHealth,
			trackedLots: []
		} as AnalyticsMemberData);

		await waitFor(() => {
			expect(screen.queryByLabelText('Loading member market evidence')).toBeNull();
		});
		await waitFor(() => {
			expect(screen.getByText('Fresh Ethiopia')).toBeTruthy();
		});
	});

	it('keeps member movement evidence loading until coverage resolves', async () => {
		const coverage = deferred<AnalyticsCoverage>();
		const baseline = createBaseline();

		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				isParchmentIntelligence: true,
				analyticsCoverage: coverage.promise
			})
		});

		// Charts and member settled while coverage is still pending: chart
		// sections render…
		await waitFor(() => {
			expect(screen.getAllByText('Origin price trends').length).toBeGreaterThan(0);
		});
		// …but the member/movement panel stays in its loading state instead of
		// reporting the empty fallback counts as unavailable movement data.
		expect(screen.getByLabelText('Loading member market evidence')).toBeTruthy();
		expect(screen.queryByText(/movement counts are currently unavailable/i)).toBeNull();

		coverage.resolve({
			stats: baseline.stats,
			movementCounts: baseline.movementCounts
		} as AnalyticsCoverage);

		await waitFor(() => {
			expect(screen.queryByLabelText('Loading member market evidence')).toBeNull();
		});
		await waitFor(() => {
			expect(screen.getByText('Fresh Ethiopia')).toBeTruthy();
		});
	});

	it('shows the upgrade teaser to non-Intelligence users without waiting on member or coverage streams', async () => {
		const coverage = deferred<AnalyticsCoverage>();
		const member = deferred<AnalyticsMemberData>();

		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				isParchmentIntelligence: false,
				analyticsCoverage: coverage.promise,
				analyticsMember: member.promise
			})
		});

		// The teaser is static — it consumes neither the member nor the coverage
		// stream, so pending streams must not hide the upgrade CTA.
		await waitFor(() => {
			expect(screen.getByText('The supplier layer runs deeper.')).toBeTruthy();
		});
		expect(screen.getByRole('link', { name: 'Start Intelligence' })).toBeTruthy();
		expect(screen.queryByLabelText('Loading member market evidence')).toBeNull();
	});

	it('replaces the KPI strip with an error notice when the coverage stream rejects', async () => {
		const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
		render(AnalyticsPage, {
			data: createData({
				analyticsCoverage: Promise.reject(new Error('coverage stream failed'))
			})
		});

		await waitFor(() => {
			expect(screen.getByText("Today's signals are unavailable.")).toBeTruthy();
		});
		// No preview zeros presented as measured KPI values, and no permanent skeleton.
		expect(screen.queryByLabelText('Market KPI strip')).toBeNull();
		expect(screen.queryByLabelText('Loading market signals')).toBeNull();
		expect(screen.getByText('Some market data did not load.')).toBeTruthy();
		consoleError.mockRestore();
	});

	it('replaces the member evidence panels with an error notice when the member stream rejects', async () => {
		const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				isParchmentIntelligence: true,
				analyticsMember: Promise.reject(new Error('member stream failed')),
				analyticsWatchlist: Promise.resolve({
					trackedLots: [
						{
							catalogId: 1,
							trackedAt: '2026-04-01T00:00:00Z',
							priceAtTracking: 4,
							name: 'Tracked despite evidence failure',
							source: 'Cafe Imports',
							country: 'Colombia',
							region: null,
							processing: 'Washed',
							stocked: true,
							wholesale: false,
							unstockedDate: null,
							currentPrice: 4.25,
							priceDelta: 0.25
						}
					]
				})
			})
		});

		await waitFor(() => {
			expect(screen.getByLabelText('Member market evidence unavailable')).toBeTruthy();
		});
		// No empty-fallback evidence presented as real supplier data, and no
		// permanent loading panel.
		expect(screen.queryByLabelText('Loading member market evidence')).toBeNull();
		expect(screen.queryByText('Fresh Ethiopia')).toBeNull();
		expect(screen.getByText('Tracked despite evidence failure')).toBeTruthy();
		expect(screen.getByText('Some market data did not load.')).toBeTruthy();
		consoleError.mockRestore();
	});

	it('replaces skeletons with an error notice when a streamed dataset rejects', async () => {
		const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { container } = render(AnalyticsPage, {
			data: createData({
				analyticsCharts: Promise.reject(new Error('snapshot stream failed'))
			})
		});

		await waitFor(() => {
			expect(screen.getByText('Some market data did not load.')).toBeTruthy();
		});
		expect(screen.getByText(/price history and chart evidence/i)).toBeTruthy();
		// Settled-with-error stops the skeletons instead of pulsing forever.
		await waitFor(() => {
			expect(container.querySelector('[aria-label="Loading Market Index"]')).toBeNull();
		});
		expect(screen.queryByLabelText('Loading market signals')).toBeNull();
		// Balanced movement plus missing significance stats must not claim price stability.
		expect(screen.getByText(/Retail arrivals and delistings roughly offset/)).toBeTruthy();
		expect(screen.queryByText(/No significant retail move/)).toBeNull();
		expect(screen.queryByText(/prices stayed within normal variance/i)).toBeNull();
		// Chat never grounds itself in partially failed data.
		expect(pageChatContext.current).toBeNull();
		consoleError.mockRestore();
	});

	it('shows immediate loading feedback before deferred analytics modules mount', async () => {
		const trendModule = deferred<Awaited<ReturnType<typeof buildPublicTrendModule>>>();
		loadPublicTrendAnalyticsModule.mockReturnValueOnce(trendModule.promise);

		render(AnalyticsPage, { data: createData() });

		await waitFor(() => {
			expect(screen.getByText('Loading market visuals')).toBeTruthy();
		});
		expect(
			screen.getByText(/the overview is ready first\. charts are loading next\./i)
		).toBeTruthy();
		expect(screen.getAllByTestId('analytics-loading-panel').length).toBeGreaterThanOrEqual(1);

		trendModule.resolve(await buildPublicTrendModule());

		await waitFor(() => {
			expect(screen.queryByText('Loading market visuals')).toBeNull();
		});

		expect(screen.getAllByTestId('analytics-stub')).toHaveLength(1);
	});

	it('keeps logged-out viewers on a compact public analytics surface', async () => {
		const view = render(AnalyticsPage, { data: createData() });

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(1);
		});

		expect(loadPublicTrendAnalyticsModule).toHaveBeenCalledTimes(1);
		expect(loadPublicAnalyticsModules).not.toHaveBeenCalled();
		expect(screen.getByText('Unlock the full market map.')).toBeTruthy();
		expect(screen.queryByText('The supplier layer runs deeper.')).toBeNull();
		expect(screen.queryByText('Processing mix')).toBeNull();

		await view.rerender({ data: createData({ session: createSession() }) });

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(3);
		});

		expect(loadPublicAnalyticsModules).toHaveBeenCalledTimes(1);
		expect(loadMemberAnalyticsModules).not.toHaveBeenCalled();
		expect(screen.getByText('The supplier layer runs deeper.')).toBeTruthy();
	});

	it('does not block anonymous trend chart rendering on hidden public chart chunks', async () => {
		loadPublicTrendAnalyticsModule.mockResolvedValueOnce(await buildPublicTrendModule());
		loadPublicAnalyticsModules.mockRejectedValueOnce(new Error('hidden chunk failed'));

		render(AnalyticsPage, { data: createData() });

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(1);
		});

		expect(loadPublicTrendAnalyticsModule).toHaveBeenCalledTimes(1);
		expect(loadPublicAnalyticsModules).not.toHaveBeenCalled();
		expect(
			screen.queryByText("We couldn't load the overview charts right now. Please retry.")
		).toBeNull();
	});

	it('loads the Parchment Intelligence chart when a viewer upgrades on the same route', async () => {
		const view = render(AnalyticsPage, {
			data: createData({ session: createSession(), isParchmentIntelligence: false })
		});

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(3);
		});
		expect(loadMemberAnalyticsModules).not.toHaveBeenCalled();

		await view.rerender({
			data: createData({ session: createSession(), isParchmentIntelligence: true })
		});

		await waitFor(() => {
			expect(loadMemberAnalyticsModules).toHaveBeenCalledTimes(1);
			expect(loadSupplierAnalyticsModules).toHaveBeenCalledTimes(1);
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(6);
		});
	});

	it('shows an actionable error state when deferred imports fail', async () => {
		loadPublicTrendAnalyticsModule.mockRejectedValueOnce(new Error('chunk load failed'));

		render(AnalyticsPage, { data: createData() });

		await waitFor(() => {
			expect(
				screen.getAllByText("We couldn't load the overview charts right now. Please retry.")
			).toHaveLength(1);
		});

		expect(screen.queryByTestId('analytics-loading-panel')).toBeNull();
		expect(screen.getAllByTestId('analytics-error-panel').length).toBeGreaterThanOrEqual(1);
		expect(screen.getAllByRole('button', { name: 'Retry loading' }).length).toBeGreaterThanOrEqual(
			1
		);
	});
});

describe('analytics command center hierarchy', () => {
	it('places market read, controls, KPI strip, and insight cards before chart evidence', async () => {
		const { container } = render(AnalyticsPage, { data: createData() });

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(1);
		});

		expect(screen.getByRole('heading', { name: 'Parchment Market Index' })).toBeTruthy();
		expect(screen.getByText('Market read')).toBeTruthy();
		expect(screen.getByText('Scope controls')).toBeTruthy();
		expect(screen.getByText('Price movement')).toBeTruthy();
		expect(screen.getByText('Availability read')).toBeTruthy();

		const marketRead = container.querySelector('[aria-labelledby="market-read-heading"]');
		const scopeControls = container.querySelector('[aria-label="Scope controls"]');
		const kpiStrip = container.querySelector('[aria-label="Market KPI strip"]');
		const insightCards = container.querySelector('[aria-label="Market insight cards"]');
		const evidenceCharts = container.querySelector('[aria-label="Evidence charts"]');

		expect(marketRead).toBeTruthy();
		expect(scopeControls).toBeTruthy();
		expect(kpiStrip).toBeTruthy();
		expect(insightCards).toBeTruthy();
		expect(evidenceCharts).toBeTruthy();
		expect(
			marketRead!.compareDocumentPosition(scopeControls!) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		expect(
			scopeControls!.compareDocumentPosition(kpiStrip!) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		expect(
			kpiStrip!.compareDocumentPosition(insightCards!) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		expect(
			insightCards!.compareDocumentPosition(evidenceCharts!) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		expect(
			evidenceCharts!.compareDocumentPosition(screen.getByText('Unlock the full market map.')) &
				Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	});

	it('labels all-scope price posture as combined retail and wholesale', async () => {
		render(AnalyticsPage, { data: createData() });

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(1);
		});

		await screen.getByRole('button', { name: 'All' }).click();

		expect(screen.getByText(/The combined retail \+ wholesale average is/i)).toBeTruthy();
	});

	it('labels public value-signal counts as all-market in every scope', async () => {
		render(AnalyticsPage, {
			data: createData({
				marketInsights: {
					valueSignals: null,
					signalsSummary: {
						total: 5,
						byType: { price_drop: 2, below_market: 3, value_quality: 0 },
						asOf: '2026-07-06',
						market: 'all'
					},
					signalsAsOf: '2026-07-06',
					moveStats: null,
					metadataProcessSeries: null,
					metadataDisclosureSeries: null,
					metadataPurveyorScoreSeries: null,
					metadataPurveyorScoreTierSeries: null
				}
			})
		});

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(1);
		});

		await screen.getByRole('button', { name: 'Wholesale' }).click();

		// The public summary is the unfiltered (retail + wholesale) count slice, so
		// it must never present itself as retail data.
		expect(screen.getByText(/5 all-market buy signals are active/i)).toBeTruthy();
		// Summary counts carry no first-stocked evidence, so below-market lots are
		// never labeled as new arrivals.
		expect(screen.getByText(/2 price drops and 3 below-market lots\./)).toBeTruthy();
		expect(screen.getByLabelText('Value signals summary').textContent).not.toMatch(/new arrival/i);
		expect(
			screen.getByText(/All-market count shown while the wholesale scope is selected/i)
		).toBeTruthy();
	});

	it('hides selected-lot actions when the selected scope has no value signals', async () => {
		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				isParchmentIntelligence: true,
				marketInsights: {
					valueSignals: [
						{
							signalType: 'price_drop',
							signalWindow: '7d',
							catalogId: 11,
							name: 'Ethiopia Test Lot',
							source: 'Atlas',
							market: 'retail',
							origin: 'Ethiopia',
							process: 'Natural',
							currentPriceLb: 4.25,
							catalogUrl: 'https://example.com/catalog?id=11',
							scoreValue: null,
							evidence: {
								segment: { origin: 'Ethiopia', process: 'Natural', market: 'retail' },
								own_trailing_window: '30d',
								own_trailing_median: 4.85,
								drop_vs_own_median_pct: -12.2
							}
						}
					],
					signalsSummary: null,
					signalsAsOf: '2026-07-06',
					moveStats: null,
					metadataProcessSeries: null,
					metadataDisclosureSeries: null,
					metadataPurveyorScoreSeries: null,
					metadataPurveyorScoreTierSeries: null
				}
			})
		});

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(6);
		});

		expect(screen.getByRole('link', { name: /View in the catalog/ })).toHaveAttribute(
			'href',
			'/catalog?coffee=11'
		);

		vi.stubGlobal(
			'fetch',
			vi.fn().mockImplementation(
				() =>
					new Response(
						JSON.stringify({
							valueSignals: [],
							moveStats: [],
							signalsSummary: null,
							signalsAsOf: null
						})
					)
			)
		);
		await screen.getByRole('button', { name: 'Wholesale' }).click();

		await waitFor(() =>
			expect(screen.getByText(/No significant wholesale buy signals this morning/i)).toBeTruthy()
		);
		expect(fetch).toHaveBeenCalledWith(
			'/api/analytics/insights?market=wholesale&window=7d',
			expect.objectContaining({ signal: expect.any(AbortSignal) })
		);
		vi.unstubAllGlobals();
		expect(screen.queryByText('View the selected coffee in the catalog.')).toBeNull();
	});

	it('starts a selected-scope request before the initial insight stream settles', async () => {
		const initial = deferred<MarketIndexInsights>();
		const scoped = deferred<MarketIndexInsights>();
		const fetchMock = vi.fn().mockResolvedValue({
			ok: true,
			json: () => scoped.promise
		});
		vi.stubGlobal('fetch', fetchMock);

		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				isParchmentIntelligence: true,
				analyticsInsights: initial.promise
			})
		});

		await screen.getByRole('button', { name: 'Wholesale' }).click();
		await waitFor(() =>
			expect(fetchMock).toHaveBeenCalledWith(
				'/api/analytics/insights?market=wholesale&window=7d',
				expect.objectContaining({ signal: expect.any(AbortSignal) })
			)
		);

		scoped.resolve({
			...createBaseline().marketInsights,
			valueSignals: [],
			moveStats: [],
			signalsAsOf: '2026-07-06'
		});
		await waitFor(() =>
			expect(screen.getByText(/No significant wholesale buy signals this morning/i)).toBeTruthy()
		);

		initial.resolve(createBaseline().marketInsights);
		vi.unstubAllGlobals();
	});

	it('preserves base metadata when the selected-scope request fails', async () => {
		const initial = deferred<MarketIndexInsights>();
		const fetchMock = vi.fn().mockResolvedValue({ ok: false });
		vi.stubGlobal('fetch', fetchMock);
		const baseMetadata = {
			period: '2026-07',
			lotCount: 10,
			supplierCount: 2,
			buckets: [
				{ key: 'washed', share: 0.7, count: 7, supplierCount: 2 },
				{ key: 'undisclosed', share: 0.3, count: 3, supplierCount: 1 }
			]
		};

		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				isParchmentIntelligence: true,
				analyticsInsights: initial.promise
			})
		});

		await screen.getByRole('button', { name: 'Wholesale' }).click();
		await waitFor(() =>
			expect(fetchMock).toHaveBeenCalledWith(
				'/api/analytics/insights?market=wholesale&window=7d',
				expect.objectContaining({ signal: expect.any(AbortSignal) })
			)
		);

		initial.resolve({
			...createBaseline().marketInsights,
			metadataProcessSeries: [baseMetadata]
		} as MarketIndexInsights);

		await waitFor(() => expect(screen.getByText('How is processing changing?')).toBeTruthy());
		expect(screen.getByText(/Failed to load: selected market insights/i)).toBeTruthy();
		expect(screen.queryByText('Loading market insights…')).toBeNull();
		vi.unstubAllGlobals();
	});

	it('opens value-signal lot details in the local CoffeeCard drawer when catalog data is attached', async () => {
		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				isParchmentIntelligence: true,
				marketInsights: {
					valueSignals: [
						{
							signalType: 'price_drop',
							signalWindow: '7d',
							catalogId: 11,
							name: 'Ethiopia Test Lot',
							source: 'Atlas',
							market: 'retail',
							origin: 'Ethiopia',
							process: 'Natural',
							currentPriceLb: 4.25,
							catalogUrl: 'https://example.com/catalog?id=11',
							scoreValue: null,
							coffee: {
								id: 11,
								name: 'Ethiopia Test Lot',
								source: 'Atlas',
								country: 'Ethiopia',
								continent: 'Africa',
								region: 'Guji',
								processing: 'Natural',
								stocked: true,
								stocked_date: '2026-07-06',
								arrival_date: null,
								last_updated: '2026-07-06',
								wholesale: false,
								cost_lb: 4.25,
								price_per_lb: 4.25,
								price_tiers: null,
								ai_tasting_notes: null,
								ai_description: null,
								link: 'https://supplier.example/coffee/11',
								purveyor_score: 82,
								purveyor_score_confidence: 0.76,
								purveyor_score_tier: 'Strong',
								purveyor_score_factors: null,
								purveyor_score_version: 'purveyor-score-v1'
							},
							evidence: {
								segment: { origin: 'Ethiopia', process: 'Natural', market: 'retail' },
								own_trailing_window: '30d',
								own_trailing_median: 4.85,
								drop_vs_own_median_pct: -12.2
							}
						}
					],
					signalsSummary: null,
					signalsAsOf: '2026-07-06',
					moveStats: null,
					metadataProcessSeries: null,
					metadataDisclosureSeries: null,
					metadataPurveyorScoreSeries: null,
					metadataPurveyorScoreTierSeries: null
				}
			})
		});

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(6);
		});

		expect(screen.queryByRole('link', { name: /View in the catalog/ })).toBeNull();
		await screen.getByRole('button', { name: 'View details for Ethiopia Test Lot' }).click();

		expect(screen.getByRole('heading', { level: 2, name: 'Ethiopia Test Lot' })).toBeTruthy();
		expect(screen.getAllByText(/Price drop:/).length).toBeGreaterThanOrEqual(2);
	});

	it('does not display below-market signals computed before comparable sets', async () => {
		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				isParchmentIntelligence: true,
				marketInsights: {
					...createBaseline().marketInsights,
					valueSignals: [
						{
							signalType: 'below_market',
							signalWindow: 'n/a',
							catalogId: 12,
							name: 'Panama Commodity Lot',
							source: 'Atlas',
							market: 'retail',
							origin: 'Panama',
							process: 'Washed',
							currentPriceLb: 8.99,
							catalogUrl: 'https://example.com/catalog?id=12',
							scoreValue: null,
							evidence: {
								segment: { origin: 'Panama', process: 'Washed', market: 'retail' },
								discount_vs_median_pct: -70.8,
								segment_median: 30.75,
								price_percentile_in_segment: 25
							}
						}
					],
					signalsAsOf: '2026-07-06'
				}
			})
		});

		await waitFor(() => {
			expect(screen.getByText(/No significant retail buy signals this morning/i)).toBeTruthy();
		});
		expect(screen.queryByText('Panama Commodity Lot')).toBeNull();
		expect(screen.queryByText(/Below market:/)).toBeNull();
	});

	it('displays comparable-set below-market signals with their evidence', async () => {
		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				isParchmentIntelligence: true,
				marketInsights: {
					...createBaseline().marketInsights,
					valueSignals: [
						{
							signalType: 'below_market',
							signalWindow: 'n/a',
							catalogId: 13,
							name: 'Guatemala Huehuetenango SHB',
							source: 'burman',
							market: 'retail',
							origin: 'Guatemala',
							process: 'Washed',
							currentPriceLb: 6.49,
							catalogUrl: 'https://example.com/catalog?id=13',
							scoreValue: null,
							evidence: {
								segment: { origin: 'Guatemala', process: 'Washed', market: 'retail' },
								discount_vs_median_pct: -33.02,
								segment_median: 9.69,
								price_percentile_in_segment: 4,
								method: 'comparable-signals-v2',
								comparable_set: {
									lot_class: 'standard',
									lots: 28,
									suppliers: 12,
									p75: 11.2,
									iqr_ratio: 1.19
								},
								confidence: 0.82,
								first_stocked: '2026-09-28'
							}
						}
					],
					signalsAsOf: '2026-09-29'
				}
			})
		});

		await waitFor(() => {
			expect(
				screen.getByText(
					'-33.0% vs the median of 28 comparable Guatemala Washed lots from 12 suppliers ($9.69/lb). New arrival.'
				)
			).toBeTruthy();
		});
		expect(screen.getByText('Guatemala Huehuetenango SHB')).toBeTruthy();
	});

	it('scopes coverage supplier-evidence reads with the selected market', async () => {
		const baseSnapshot = createBaseline().snapshots[0];
		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				snapshots: [
					baseSnapshot,
					{
						...baseSnapshot,
						origin: 'Ethiopia',
						supplier_count: 2,
						sample_size: 3
					},
					{ ...createBaseline().snapshots[1] }
				]
			})
		});

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(3);
		});

		// Retail scope: Ethiopia rests on 2 suppliers, so coverage flags it as thin evidence.
		expect(screen.getByText(/1 of 2 retail origins rest on fewer than 3 suppliers/i)).toBeTruthy();
		expect(screen.getByText(/Treat medians for Ethiopia/i)).toBeTruthy();

		await screen.getByRole('button', { name: 'Wholesale' }).click();

		// Wholesale scope: only Colombia (3 suppliers) is indexed, so coverage is comparison-grade.
		expect(screen.getByText(/All 1 wholesale origins have 3\+ supplier coverage/i)).toBeTruthy();
		expect(screen.queryByText(/Treat medians for Ethiopia/i)).toBeNull();
	});

	it('compares combined-scope origin movers per segment instead of averaging medians', async () => {
		const [retail, wholesale] = createBaseline().snapshots;
		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				snapshots: [
					{ ...retail, snapshot_date: '2026-04-01', price_median: 4.1, sample_size: 9 },
					{ ...wholesale, snapshot_date: '2026-04-01', price_median: 3.5, sample_size: 60 },
					{ ...retail, snapshot_date: '2026-04-08', price_median: 4.1, sample_size: 9 },
					{ ...wholesale, snapshot_date: '2026-04-08', price_median: 3.675, sample_size: 60 }
				]
			})
		});

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(3);
		});
		await screen.getByRole('button', { name: 'All' }).click();

		// Wholesale moved +5% and retail held; a sample-weighted mean of the two
		// medians is not a combined median, so each segment is read on its own.
		expect(
			screen.getByText(
				/Colombia \(Wholesale\) leads combined retail \+ wholesale movement, \+5\.0% week over week/
			)
		).toBeTruthy();
		expect(screen.queryByText(/^Colombia leads/)).toBeNull();
	});

	it('says origin moves are not comparable when no origin has three suppliers on both dates', async () => {
		const [retail] = createBaseline().snapshots;
		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				snapshots: [
					{ ...retail, snapshot_date: '2026-04-01', price_median: 4.1, supplier_count: 2 },
					{ ...retail, snapshot_date: '2026-04-08', price_median: 4.1, supplier_count: 2 }
				]
			})
		});

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(3);
		});

		expect(
			screen.getByText(
				/No retail origin has three or more suppliers on both dates, so week-over-week origin moves aren't comparable yet/
			)
		).toBeTruthy();
		expect(screen.queryByText(/held within 2%/)).toBeNull();
	});

	it('uses the canonical combined median for origin benchmarks in the combined scope', async () => {
		const baseline = createBaseline();
		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				isParchmentIntelligence: true,
				originRangeData: [
					...baseline.originRangeData,
					{
						origin: 'Colombia',
						market_scope: 'all',
						price_min: 3.3,
						price_max: 4.5,
						price_avg: 3.86,
						price_median: 3.9,
						price_q1: 3.5,
						price_q3: 4.2,
						sample_size: 16,
						supplier_count: 5
					}
				]
			})
		});

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(6);
		});
		await screen.getByRole('button', { name: 'All' }).click();

		const table = screen.getByText('Origin benchmarks').closest('div')!;
		// Merged retail (4.1, n=9) and wholesale (3.5, n=7) medians would average to $3.84.
		await waitFor(() => {
			expect(table.textContent).toContain('$3.90');
		});
		expect(table.textContent).not.toContain('$3.84');
	});

	it('surfaces watchlist signals scoped to the selected market', async () => {
		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				analyticsWatchlist: Promise.resolve({
					trackedLots: [
						{
							catalogId: 1,
							trackedAt: '2026-04-01T00:00:00Z',
							priceAtTracking: 4.0,
							name: 'Tracked Retail Lot',
							source: 'Cafe Imports',
							country: 'Colombia',
							region: null,
							processing: 'Washed',
							stocked: false,
							wholesale: false,
							unstockedDate: '2026-04-05',
							currentPrice: 4.5,
							priceDelta: 0.5
						},
						{
							catalogId: 2,
							trackedAt: '2026-04-02T00:00:00Z',
							priceAtTracking: null,
							name: 'Tracked Wholesale Lot',
							source: 'Crown Jewels',
							country: 'Ethiopia',
							region: null,
							processing: 'Natural',
							stocked: true,
							wholesale: true,
							unstockedDate: null,
							currentPrice: 3.9,
							priceDelta: null
						}
					]
				})
			})
		});

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(3);
		});

		// Retail scope shows only the retail tracked lot, including its delisting alert.
		expect(screen.getByLabelText('Watchlist signals')).toBeTruthy();
		expect(screen.getByText(/1 tracked retail lot · 1 delisted since tracking/i)).toBeTruthy();
		expect(screen.getByText('Tracked Retail Lot')).toBeTruthy();
		expect(screen.queryByText('Tracked Wholesale Lot')).toBeNull();

		await screen.getByRole('button', { name: 'Wholesale' }).click();

		expect(screen.getByText('Tracked Wholesale Lot')).toBeTruthy();
		expect(screen.queryByText('Tracked Retail Lot')).toBeNull();
	});
});

describe('analytics section navigator', () => {
	it('keeps page-local section navigation out of the report body', async () => {
		render(AnalyticsPage, { data: createData() });

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(1);
		});

		expect(screen.queryByRole('navigation', { name: 'Market Index sections' })).toBeNull();
		expect(screen.queryByRole('link', { name: 'Sign in to use Cherry AI' })).toBeNull();
		expect(screen.queryByText(/opens with your current scope and movement window/i)).toBeNull();
		expect(screen.queryByText('Open catalog evidence')).toBeNull();
		expect(screen.queryByText('Compare supplier evidence')).toBeNull();
		expect(screen.queryByText('Review machine access')).toBeNull();
		expect(screen.queryByText('Watch this scope')).toBeNull();
		expect(screen.queryByRole('link', { name: 'Open catalog' })).toBeNull();
		expect(screen.queryByRole('link', { name: 'Review API plans' })).toBeNull();
		expect(screen.queryByRole('button', { name: 'Watchlists not live' })).toBeNull();
	});

	it('renders an anchor target for every anonymous report-section link', async () => {
		const { container } = render(AnalyticsPage, { data: createData() });

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(1);
		});

		for (const link of getAnalyticsSectionLinks({ includeListingTrends: false })) {
			expect(container.querySelector(link.href)).toBeTruthy();
		}
		expect(container.querySelector('#listing-trends')).toBeNull();
		expect(container.querySelector('#disclosure-index')).toBeNull();
	});

	it('renders an anchor target for every signed-in report-section link', async () => {
		const { container } = render(AnalyticsPage, {
			data: createData({ session: createSession(), role: 'viewer' })
		});

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(3);
		});

		for (const link of getAnalyticsSectionLinks({ includeListingTrends: true })) {
			expect(container.querySelector(link.href)).toBeTruthy();
		}
		// Links saved before the section was renamed still land on it.
		expect(container.querySelector('#listing-trends #disclosure-index')).toBeTruthy();
	});

	it('goes to a section linked by its old name once the section has streamed in', async () => {
		const scrolled: string[] = [];
		const original = HTMLElement.prototype.scrollIntoView;
		HTMLElement.prototype.scrollIntoView = function () {
			scrolled.push(this.id);
		};
		window.location.hash = '#disclosure-index';
		try {
			render(AnalyticsPage, { data: createData({ session: createSession(), role: 'viewer' }) });
			await waitFor(() => expect(scrolled).toEqual(['disclosure-index']));
		} finally {
			window.location.hash = '';
			HTMLElement.prototype.scrollIntoView = original;
		}
	});

	it('includes bounded analytics context in the chat CTA prompt for entitled users', async () => {
		render(AnalyticsPage, {
			data: createData({ session: createSession(), role: 'viewer', isParchmentIntelligence: true })
		});

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(6);
		});

		const chatLink = screen.getByRole('link', { name: 'Analyze with Cherry AI' });
		const url = new URL(chatLink.getAttribute('href') ?? '', 'https://example.com');
		const prompt = url.searchParams.get('prompt');

		expect(url.pathname).toBe('/chat');
		expect(url.searchParams.get('source')).toBe('analytics');
		expect(url.searchParams.has('analyticsContext')).toBe(false);
		expect(prompt).not.toContain('Context JSON:');
		expect(prompt).not.toContain('Entitlement:');
		expect(prompt).toContain('Do not claim that anything has been saved');
		expectPromptLine(prompt, 'Scope: retail');
		expectPromptLine(prompt, 'Movement window: 7d');
		expectPromptLine(prompt, 'Origin: not selected');
		expectPromptLine(prompt, 'Process: not selected');
		expectPromptLine(prompt, 'Supplier: not selected');
		expectPromptLine(prompt, 'Latest index date: 2026-04-08');
		expectPromptLine(prompt, 'Stocked listings: 84');
		expectPromptLine(prompt, 'Suppliers in scope: 3');
		expectPromptLine(prompt, 'Origins in scope: 5');
		expectPromptLine(prompt, 'Access level: Parchment Intelligence');
		expectPromptLine(prompt, 'Visible evidence:');
		expect(prompt).toContain('supplier-comparison');
		expect(screen.queryByRole('link', { name: 'Jump to supplier comparison' })).toBeNull();
	});

	it('allows roasting-only members to ask with analytics context without unlocking supplier comparison', async () => {
		render(AnalyticsPage, {
			data: createData({ session: createSession(), role: 'member', isParchmentIntelligence: false })
		});

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(3);
		});

		const chatLink = screen.getByRole('link', { name: 'Analyze with Cherry AI' });
		const url = new URL(chatLink.getAttribute('href') ?? '', 'https://example.com');
		const prompt = url.searchParams.get('prompt');

		expect(url.pathname).toBe('/chat');
		expectPromptLine(prompt, 'Access level: Mallard Studio');
		expect(screen.queryByRole('link', { name: 'Upgrade to compare' })).toBeNull();
		expect(screen.queryByRole('button', { name: 'Watchlists not live' })).toBeNull();
	});

	it('marks users with both Intelligence and Roasting access as both in chat context', async () => {
		render(AnalyticsPage, {
			data: createData({ session: createSession(), role: 'member', isParchmentIntelligence: true })
		});

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(6);
		});

		const chatLink = screen.getByRole('link', { name: 'Analyze with Cherry AI' });
		const url = new URL(chatLink.getAttribute('href') ?? '', 'https://example.com');
		const prompt = url.searchParams.get('prompt');

		expectPromptLine(prompt, 'Access level: Parchment Intelligence and Mallard Studio');
		expect(prompt).toContain('supplier-comparison');
	});

	it('uses one primary upgrade CTA for signed-in viewers without intelligence access', async () => {
		render(AnalyticsPage, { data: createData({ session: createSession(), role: 'viewer' }) });

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(3);
		});

		expect(screen.queryByRole('link', { name: 'Upgrade to use Cherry AI' })).toBeNull();
		expect(
			screen.queryByRole('link', { name: 'Upgrade to use Cherry AI from Market Index summary' })
		).toBeNull();
		expect(screen.getAllByRole('link', { name: 'Start Intelligence' })).toHaveLength(1);
		expect(screen.getAllByText(/Parchment Intelligence/).length).toBeGreaterThanOrEqual(1);
		expect(screen.queryByRole('link', { name: 'Analyze with Cherry AI' })).toBeNull();
	});
});

describe('analytics premium boundary copy', () => {
	it('keeps arrivals and delistings behind the Parchment Intelligence boundary on the baseline surface', async () => {
		render(AnalyticsPage, { data: createData() });

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(1);
		});

		expect(screen.queryByRole('button', { name: 'Spread' })).toBeNull();
		expect(screen.getByText('Unlock the full market map.')).toBeTruthy();
		expect(screen.getByText(/Supplier price ranges and lot-level previews/i)).toBeTruthy();
		expect(screen.getByText(/Arrivals, delistings, and movement by origin/i)).toBeTruthy();
		expect(screen.queryByText('The supplier layer runs deeper.')).toBeNull();
		expect(screen.queryByRole('link', { name: 'Start Intelligence' })).toBeNull();
		expect(screen.getByRole('link', { name: 'See plans' })).toBeTruthy();
		expect(screen.queryByText('Fresh Ethiopia')).toBeNull();
		expect(screen.queryByText('Recently Gone')).toBeNull();
	});

	it('keeps supplier and movement summaries inside chart descriptions instead of side read panels', async () => {
		render(AnalyticsPage, {
			data: createData({ session: createSession(), isParchmentIntelligence: true })
		});

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(6);
		});

		expect(
			screen.getAllByText((_content, element) =>
				Boolean(
					element?.textContent?.match(
						/Each supplier's price range across public stocked lots in this scope:\s*1 supplier across 1 preview lot/i
					)
				)
			).length
		).toBeGreaterThan(0);
		expect(screen.queryByText('Supplier read')).toBeNull();
		expect(screen.queryByText('Window summary')).toBeNull();
	});

	it('shows Intelligence users how much suppliers say, over the listings we have read', async () => {
		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				isParchmentIntelligence: true,
				marketInsights: {
					valueSignals: null,
					signalsSummary: null,
					signalsAsOf: null,
					moveStats: null,
					metadataProcessSeries: null,
					metadataDisclosureSeries: [
						{
							period: '2026-06-01',
							lotCount: 20,
							supplierCount: 4,
							buckets: [
								{ key: 'undisclosed', share: 0.5, count: 10, supplierCount: 3 },
								{ key: 'structured', share: 0.3, count: 6, supplierCount: 4 },
								{ key: 'none', share: 0.1, count: 2, supplierCount: 1 },
								{ key: 'high_detail', share: 0.1, count: 2, supplierCount: 1 }
							]
						}
					],
					metadataPurveyorScoreSeries: [
						{
							period: '2026-06-01',
							lotCount: 20,
							supplierCount: 4,
							buckets: [
								{ key: 'p25', value: 66, count: 20, supplierCount: 4 },
								{ key: 'p50', value: 78, count: 20, supplierCount: 4 },
								{ key: 'p75', value: 88, count: 20, supplierCount: 4 }
							]
						}
					],
					metadataPurveyorScoreTierSeries: [
						{
							period: '2026-06-01',
							lotCount: 20,
							supplierCount: 4,
							buckets: [
								{ key: 'Strong', share: 0.4, count: 8, supplierCount: 4 },
								{ key: 'Solid', share: 0.35, count: 7, supplierCount: 3 },
								{ key: 'Unscored', share: 0.25, count: 5, supplierCount: 2 }
							]
						}
					]
				}
			})
		});

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(6);
		});

		expect(screen.getByText('Purveyor Score over time')).toBeTruthy();
		expect(screen.queryByText(/confidence over time/)).toBeNull();
		expect(screen.getByText('How complete are listing details?')).toBeTruthy();
		expect(screen.getAllByText('Latest median')).toHaveLength(1);
		expect(screen.getByText('78')).toBeTruthy();

		const chart = screen
			.getByRole('heading', { name: 'How much do suppliers say about processing?' })
			.closest('div') as HTMLElement;
		// 10 of the 20 are unread, so the shares are of the other 10.
		const legend = (label: string) =>
			within(chart).getByText(label).parentElement?.textContent?.replace(/\s+/g, ' ').trim();
		expect(legend('Method or drying')).toBe('Method or drying 60%');
		expect(legend('Fermentation time or added ingredients')).toBe(
			'Fermentation time or added ingredients 20%'
		);
		expect(legend('Nothing')).toBe('Nothing 20%');
		expect(chart).toHaveTextContent('Covers the 10 of 20 coffees whose processing we have read');
		expect(document.body).not.toHaveTextContent(/disclos|transparen/i);
	});

	it('offers the listing trends to a member without Intelligence as an upgrade', async () => {
		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				role: 'member',
				marketInsights: {
					valueSignals: null,
					signalsSummary: null,
					signalsAsOf: null,
					moveStats: null,
					metadataProcessSeries: [
						{
							period: '2026-06-01',
							lotCount: 20,
							supplierCount: 4,
							buckets: [
								{ key: 'Washed', share: 0.6, count: 12, supplierCount: 4 },
								{ key: 'undisclosed', share: 0.4, count: 8, supplierCount: 3 }
							]
						}
					],
					metadataDisclosureSeries: null,
					metadataPurveyorScoreSeries: null,
					metadataPurveyorScoreTierSeries: null
				}
			})
		});

		expect(await screen.findByText('See how much suppliers say.')).toBeInTheDocument();
		expect(screen.getByText('No method recorded')).toBeInTheDocument();
		expect(screen.queryByText('How much do suppliers say about processing?')).toBeNull();
		expect(document.body).not.toHaveTextContent(/disclos|transparen/i);
	});

	it('labels unpublished metadata months when the API reports ISO date periods', async () => {
		const month = (period: string) => ({
			period,
			lotCount: 20,
			supplierCount: 4,
			buckets: [{ key: 'structured', share: 0.55, count: 11, supplierCount: 4 }]
		});
		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				isParchmentIntelligence: true,
				marketInsights: {
					valueSignals: null,
					signalsSummary: null,
					signalsAsOf: null,
					moveStats: null,
					metadataProcessSeries: null,
					metadataDisclosureSeries: [month('2026-06-01'), month('2026-07-01'), month('2026-09-01')],
					metadataPurveyorScoreSeries: null,
					metadataPurveyorScoreTierSeries: null
				}
			})
		});

		await waitFor(() => {
			expect(screen.getByText(/No data was published for Aug 2026/)).toBeTruthy();
		});
	});

	it('restores premium supplier analytics modules instead of static fallback tables', async () => {
		render(AnalyticsPage, {
			data: createData({ session: createSession(), isParchmentIntelligence: true })
		});

		await waitFor(() => {
			expect(loadMemberAnalyticsModules).toHaveBeenCalledTimes(1);
			expect(loadSupplierAnalyticsModules).toHaveBeenCalledTimes(1);
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(6);
		});
	});

	it('defaults arrivals and delistings to a 7-day window and allows switching back to 30 days', async () => {
		render(AnalyticsPage, {
			data: createData({ session: createSession(), isParchmentIntelligence: true })
		});

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(6);
		});

		expect(screen.getByText('Fresh Ethiopia')).toBeTruthy();
		expect(screen.getByText('Recently Gone')).toBeTruthy();
		expect(screen.queryByText('Older Arrival')).toBeNull();
		expect(screen.queryByText('Older Gone')).toBeNull();

		const thirtyDayButtons = screen.getAllByRole('button', { name: '30d' });
		await thirtyDayButtons[0].click();

		await waitFor(() => {
			expect(screen.getByText('Older Arrival')).toBeTruthy();
			expect(screen.getByText('Older Gone')).toBeTruthy();
		});
	});

	it('uses loaded movement rows instead of exact zero counts when movement counts are unavailable', async () => {
		render(AnalyticsPage, {
			data: createData({
				session: createSession(),
				isParchmentIntelligence: true,
				movementCounts: {
					available: false,
					arrivals: {
						sevenDay: { retail: 0, wholesale: 0 },
						thirtyDay: { retail: 0, wholesale: 0 }
					},
					delistings: {
						sevenDay: { retail: 0, wholesale: 0 },
						thirtyDay: { retail: 0, wholesale: 0 }
					}
				}
			})
		});

		await waitFor(() => {
			expect(screen.getAllByTestId('analytics-stub')).toHaveLength(6);
		});

		expect(screen.getByText('Fresh Ethiopia')).toBeTruthy();
		expect(screen.getByText('Recently Gone')).toBeTruthy();
		// Without reliable window counts the panel opens the loaded rows and makes
		// no "all"/freshness claim.
		expect(
			screen.getAllByRole('button', { name: /Open 2 loaded rows/ }).length
		).toBeGreaterThanOrEqual(1);
		expect(screen.queryByRole('button', { name: /View all [02]/ })).toBeNull();
		expect(screen.getByText(/movement counts are currently unavailable/i)).toBeTruthy();
	});
});
