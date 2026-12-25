import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '@supabase/supabase-js';
import type { UserRole } from '$lib/types/auth.types';
import { anonymousPrincipal, cookieSessionPrincipal } from '$lib/server/principal.test-utils';

const mockCreateParchmentServerClient = vi.fn();
const mockCatalogList = vi.fn();
const mockCatalogOriginPriceStats = vi.fn();
const mockBuildPublicMeta = vi.fn();
const mockResolvePublicPageSocialImage = vi.fn();
const mockGenerateOrganizationSchema = vi.fn();
const mockGenerateCoffeeCollectionSchema = vi.fn();
const mockGenerateSchemaGraph = vi.fn();
const mockCreateSchemaService = vi.fn();
const mockGetTrackedLotIds = vi.fn();
const mockGetActiveSourcingBriefMatches = vi.fn();

class MockCatalogSchemaUnavailableError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'CatalogSchemaUnavailableError';
	}
}

vi.mock('$lib/server/parchmentClient', async (importOriginal) => ({
	...(await importOriginal<typeof import('$lib/server/parchmentClient')>()),
	createParchmentServerClient: mockCreateParchmentServerClient
}));

vi.mock('$lib/catalog/catalogResourceItem', () => ({
	toCatalogResourceItem: (item: Record<string, unknown>) => ({
		...item,
		process: {
			base_method: item.processing_base_method ?? null,
			fermentation_type: item.fermentation_type ?? null,
			additives: item.process_additives ?? null,
			additive_detail: item.process_additive_detail ?? null,
			fermentation_duration_hours: item.fermentation_duration_hours ?? null,
			drying_method: item.drying_method ?? null,
			notes: item.processing_notes ?? null,
			disclosure_level: item.processing_disclosure_level ?? null,
			confidence: item.processing_confidence ?? null,
			evidence_available: Boolean(item.processing_evidence_available)
		}
	})
}));

vi.mock('$lib/seo/meta', () => ({
	buildPublicMeta: mockBuildPublicMeta,
	resolvePublicPageSocialImage: mockResolvePublicPageSocialImage
}));

vi.mock('$lib/services/schemaService', () => ({
	createSchemaService: mockCreateSchemaService
}));

vi.mock('$lib/server/trackedLots', () => ({
	getTrackedLotIds: mockGetTrackedLotIds
}));

vi.mock('$lib/server/parchmentProcurement', () => ({
	getActiveSourcingBriefMatches: mockGetActiveSourcingBriefMatches
}));

let load: typeof import('./+page.server').load;

const catalogRows = [
	{
		id: 1,
		name: 'Alpha',
		processing_base_method: 'washed',
		fermentation_type: 'anaerobic',
		process_additives: ['none'],
		process_additive_detail: null,
		fermentation_duration_hours: 48,
		drying_method: 'raised_bed',
		processing_notes: 'Slow fermentation',
		processing_disclosure_level: 'high_detail',
		processing_confidence: 0.85,
		processing_evidence_available: true
	}
];

beforeEach(async () => {
	vi.resetModules();
	vi.clearAllMocks();

	mockCatalogList.mockResolvedValue({
		data: {
			data: catalogRows,
			pagination: {
				page: 1,
				limit: 15,
				total: 42,
				totalPages: 3,
				hasNext: true,
				hasPrev: false
			}
		}
	});
	mockCatalogOriginPriceStats.mockResolvedValue({
		data: { originPriceStats: [] },
		error: null
	});
	mockCreateParchmentServerClient.mockResolvedValue({
		catalog: {
			list: mockCatalogList,
			originPriceStats: mockCatalogOriginPriceStats
		}
	});
	mockBuildPublicMeta.mockImplementation((value) => value);
	mockResolvePublicPageSocialImage.mockReturnValue('/og/catalog.jpg');
	mockGenerateOrganizationSchema.mockReturnValue({ '@type': 'Organization' });
	mockGenerateCoffeeCollectionSchema.mockReturnValue({ '@type': 'ItemList' });
	mockGenerateSchemaGraph.mockReturnValue({ '@graph': [] });
	mockCreateSchemaService.mockReturnValue({
		generateOrganizationSchema: mockGenerateOrganizationSchema,
		generateCoffeeCollectionSchema: mockGenerateCoffeeCollectionSchema,
		generateSchemaGraph: mockGenerateSchemaGraph
	});
	mockGetTrackedLotIds.mockResolvedValue([]);
	mockGetActiveSourcingBriefMatches.mockResolvedValue([]);

	({ load } = await import('./+page.server'));
});

function makeMockSupabase(pricingRows: Array<Record<string, unknown>> = []) {
	const queryChain = {
		select: vi.fn().mockReturnThis(),
		eq: vi.fn().mockReturnThis(),
		limit: vi.fn().mockResolvedValue({ data: pricingRows, error: null })
	};
	return {
		kind: 'session-client',
		from: vi.fn().mockReturnValue(queryChain),
		queryChain
	};
}

function makeLoadInput(
	role: UserRole,
	session: Session | null,
	url = 'https://app.test/catalog',
	pricingRows: Array<Record<string, unknown>> = []
) {
	const principal = session ? cookieSessionPrincipal(role, { session }) : anonymousPrincipal();
	return {
		locals: {
			supabase: makeMockSupabase(pricingRows),
			principal
		},
		url: new URL(url),
		request: new Request(url),
		fetch: vi.fn()
	} as unknown as Parameters<typeof load>[0];
}

function makeLoadInputWithPrincipal(
	role: UserRole,
	session: Session | null,
	principal: { isAuthenticated: true; userId: string; ppiAccess: boolean },
	url = 'https://app.test/catalog'
) {
	const canonicalPrincipal = cookieSessionPrincipal(role, {
		session,
		userId: principal.userId,
		ppiAccess: principal.ppiAccess
	});
	return {
		locals: {
			supabase: makeMockSupabase(),
			principal: canonicalPrincipal
		},
		url: new URL(url),
		request: new Request(url),
		fetch: vi.fn()
	} as unknown as Parameters<typeof load>[0];
}

describe('/catalog page load', () => {
	it.each(['true', 'false'])(
		'forwards decaf=%s independently of farm processing for members',
		async (decaf) => {
			await load(
				makeLoadInput(
					'member',
					{ access_token: 'member-token' } as Session,
					`https://app.test/catalog?decaf=${decaf}&processing_base_method=Natural`
				)
			);
			expect(mockCatalogList).toHaveBeenCalledWith(
				expect.objectContaining({ decaf, processing_base_method: 'Natural' })
			);
		}
	);

	it.each(['true', 'false'])(
		'strips anonymous decaf=%s with a free-sign-in notice',
		async (decaf) => {
			const result = (await load(
				makeLoadInput('viewer', null, `https://app.test/catalog?decaf=${decaf}`)
			)) as { catalogAccessNotice: unknown };
			expect(mockCatalogList.mock.calls[0][0]).not.toHaveProperty('decaf');
			expect(result.catalogAccessNotice).toMatchObject({
				deniedParams: ['decaf'],
				status: 401,
				message: 'Sign in with a free account to filter by decaf status.'
			});
		}
	);

	it.each(['true', 'false'])(
		'preserves Viewer decaf=%s while stripping paid farm-process filters',
		async (decaf) => {
			const result = (await load(
				makeLoadInput(
					'viewer',
					{ access_token: 'viewer-token' } as Session,
					`https://app.test/catalog?decaf=${decaf}&processing_base_method=Natural`
				)
			)) as {
				catalogAccessNotice: unknown;
				initialCatalogState: { filters: Record<string, unknown> };
			};
			expect(mockCatalogList.mock.calls[0][0]).toMatchObject({ decaf });
			expect(mockCatalogList.mock.calls[0][0]).not.toHaveProperty('processing_base_method');
			expect(result.catalogAccessNotice).toMatchObject({
				deniedParams: ['processing_base_method']
			});
		}
	);

	it('explains free sign-in for anonymous legacy Decaf links while stripping the alias', async () => {
		const result = (await load(
			makeLoadInput('viewer', null, 'https://app.test/catalog?processing_base_method=Decaf')
		)) as { catalogAccessNotice: unknown };
		expect(mockCatalogList.mock.calls[0][0]).not.toHaveProperty('processing_base_method');
		expect(result.catalogAccessNotice).toMatchObject({
			status: 401,
			deniedParams: ['processing_base_method'],
			message: 'Sign in with a free account to filter by decaf status.'
		});
	});

	it('preserves the exact legacy Decaf alias for Viewers, including contradictory criteria', async () => {
		const result = (await load(
			makeLoadInput(
				'viewer',
				{ access_token: 'viewer-token' } as Session,
				'https://app.test/catalog?decaf=false&processing_base_method=Decaf&fermentation_type=Anaerobic'
			)
		)) as { catalogAccessNotice: unknown };
		expect(mockCatalogList.mock.calls[0][0]).toMatchObject({
			decaf: 'false',
			processing_base_method: 'Decaf'
		});
		expect(mockCatalogList.mock.calls[0][0]).not.toHaveProperty('fermentation_type');
		expect(result.catalogAccessNotice).toMatchObject({ deniedParams: ['fermentation_type'] });
	});

	it('uses public-demo for anonymous catalog reads and session mode for viewer sessions', async () => {
		const viewerSession = { access_token: 'cookie-token' } as Session | null;

		const result = (await load(makeLoadInput('viewer', null))) as {
			data: Array<Record<string, unknown>>;
			trainingData: Array<Record<string, unknown>>;
			pagination: {
				page: number;
				limit: number;
				total: number;
				totalPages: number;
				hasNext: boolean;
				hasPrev: boolean;
			};
			initialCatalogState: {
				showWholesale: boolean;
				sortField: string | null;
				sortDirection: 'asc' | 'desc' | null;
			};
		};
		await load(makeLoadInput('viewer', viewerSession));

		expect(mockCreateParchmentServerClient).toHaveBeenNthCalledWith(1, expect.anything(), {
			mode: 'public-demo'
		});
		expect(mockCreateParchmentServerClient).toHaveBeenNthCalledWith(2, expect.anything(), {
			mode: 'session'
		});
		expect(mockCatalogList).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining({
				stocked: 'true',
				projection: 'summary',
				showWholesale: 'true',
				wholesaleOnly: 'false',
				page: 1,
				limit: 15
			})
		);
		expect(result.data[0]).toMatchObject({
			id: 1,
			name: 'Alpha',
			process: {
				base_method: 'washed',
				fermentation_type: 'anaerobic',
				additives: ['none'],
				disclosure_level: 'high_detail',
				confidence: 0.85,
				evidence_available: true
			}
		});
		expect(result.trainingData).toEqual(result.data);
		expect(result.initialCatalogState).toMatchObject({
			showWholesale: true,
			sortField: null,
			sortDirection: null
		});
		expect(result.pagination).toEqual({
			page: 1,
			limit: 15,
			total: 42,
			totalPages: 3,
			hasNext: true,
			hasPrev: false
		});
	});

	it('hydrates multiple regions and sends every selection to Parchment', async () => {
		const result = await load(
			makeLoadInput(
				'member',
				{ access_token: 'member-token' } as Session,
				'https://app.test/catalog?region=Huila&region=Cauca'
			)
		);
		if (!result) throw new Error('Expected catalog page data');
		expect(result.initialCatalogState.filters.region).toEqual(['Huila', 'Cauca']);
		expect(mockCatalogList).toHaveBeenCalledWith(
			expect.objectContaining({ region: ['Huila', 'Cauca'] })
		);
	});

	it('hydrates filtered catalog URLs from query params on first load', async () => {
		const memberSession = { access_token: 'member-token' } as Session | null;
		await load(
			makeLoadInput(
				'member',
				memberSession,
				'https://app.test/catalog?country=Ethiopia&processing=Washed&cultivar_detail=Gesha&name=guji&score_value_min=86&score_value_max=90&price_per_lb_min=7.25&price_per_lb_max=8.5&elevation_min_masl=1200&elevation_max_masl=1900&include_unknown_elevation=true&arrival_date=2026-03-01&stocked_date=2026-04-01&stocked_days=30&page=2&sortField=score_value&sortDirection=asc'
			)
		);

		expect(mockCatalogList).toHaveBeenCalledWith(
			expect.objectContaining({
				country: 'Ethiopia',
				processing: 'Washed',
				variety: 'Gesha',
				name: 'guji',
				scoreValueMin: 86,
				scoreValueMax: 90,
				pricePerLbMin: 7.25,
				pricePerLbMax: 8.5,
				elevationMinMasl: 1200,
				elevationMaxMasl: 1900,
				includeUnknownElevation: 'true',
				arrivalDate: '2026-03-01',
				stockedDate: '2026-04-01',
				stockedDays: 30,
				page: 2,
				limit: 15,
				sort: 'score_value',
				order: 'asc'
			})
		);
	});

	it('hydrates catalog coffee deep links even when the target is outside current filters or unstocked', async () => {
		mockCatalogList
			.mockResolvedValueOnce({
				data: {
					data: catalogRows,
					pagination: { total: 42 }
				}
			})
			.mockResolvedValueOnce({
				data: {
					data: [
						{
							id: 99,
							name: 'Deep Link Coffee',
							country: 'Colombia',
							public_coffee: true,
							wholesale: false,
							stocked: false
						}
					],
					pagination: { total: 1 }
				}
			});

		const result = (await load(
			makeLoadInput('viewer', null, 'https://app.test/catalog?coffee=99&country=Ethiopia&page=2')
		)) as {
			data: Array<{ id: number; name: string }>;
			deepLinkCoffee: Promise<{ id: number; name: string } | null>;
			pagination: { total: number };
		};

		expect(mockCatalogList).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining({
				country: 'Ethiopia',
				stocked: 'true',
				showWholesale: 'true',
				wholesaleOnly: 'false',
				page: 2,
				limit: 15
			})
		);
		// The off-page deep-link fetch is now a deferred/streamed second call, so it
		// never blocks the critical rows: the main list is the only awaited call and
		// the deep-linked coffee streams in separately.
		expect(mockCatalogList).toHaveBeenNthCalledWith(
			2,
			expect.objectContaining({
				coffeeIds: '99',
				stocked: 'all',
				showWholesale: 'true',
				wholesaleOnly: 'false',
				page: 1,
				limit: 1
			})
		);
		expect(mockCatalogList.mock.calls[1][0]).not.toMatchObject({ country: 'Ethiopia' });
		// Critical payload holds only the main-page rows; the deep-link card hydrates
		// from the streamed promise instead of being prepended server-side.
		expect(result.data.map((coffee) => coffee.id)).toEqual([1]);
		const deepLinkCoffee = await result.deepLinkCoffee;
		expect(deepLinkCoffee?.id).toBe(99);
		expect(result.pagination.total).toBe(42);
	});

	it('does not refetch a catalog coffee deep link that is already in the rendered result set', async () => {
		const result = (await load(
			makeLoadInput('viewer', null, 'https://app.test/catalog?coffee=1')
		)) as {
			data: Array<{ id: number }>;
			deepLinkCoffee: Promise<{ id: number } | null>;
		};

		expect(mockCatalogList).toHaveBeenCalledTimes(1);
		expect(result.data.map((coffee) => coffee.id)).toEqual([1]);
		expect(await result.deepLinkCoffee).toBeNull();
	});

	it('strips anonymous process transparency query params before catalog search', async () => {
		const result = (await load(
			makeLoadInput(
				'viewer',
				null,
				'https://app.test/catalog?processing_base_method=natural&fermentation_type=anaerobic&process_additive=fruit&has_additives=true&processing_disclosure_level=high_detail&processing_confidence_min=0.8'
			)
		)) as {
			initialCatalogState: { filters: Record<string, unknown> };
			catalogAccess: { canUseProcessFacets: boolean };
			catalogAccessNotice: { status: number; deniedParams: string[] } | null;
		};

		expect(mockCatalogList).toHaveBeenCalledWith(
			expect.not.objectContaining({
				processing_base_method: 'natural',
				fermentation_type: 'anaerobic',
				process_additive: 'fruit',
				has_additives: 'true',
				processing_disclosure_level: 'high_detail',
				processing_confidence_min: 0.8
			})
		);
		expect(result.initialCatalogState.filters).not.toHaveProperty('processing_base_method');
		expect(result.catalogAccess.canUseProcessFacets).toBe(false);
		expect(result.catalogAccessNotice).toMatchObject({
			status: 401,
			deniedParams: [
				'processing_base_method',
				'fermentation_type',
				'process_additive',
				'has_additives',
				'processing_disclosure_level',
				'processing_confidence_min'
			]
		});
	});

	it('does not show an entitlement notice for empty anonymous process transparency params', async () => {
		const result = (await load(
			makeLoadInput(
				'viewer',
				null,
				'https://app.test/catalog?processing_base_method=&fermentation_type=&process_additive=&has_additives=&processing_disclosure_level=&processing_confidence_min='
			)
		)) as {
			initialCatalogState: { filters: Record<string, unknown> };
			catalogAccessNotice: { status: number; deniedParams: string[] } | null;
		};

		expect(mockCatalogList).toHaveBeenCalledWith(
			expect.not.objectContaining({
				processing_base_method: expect.anything(),
				fermentation_type: expect.anything(),
				process_additive: expect.anything(),
				has_additives: expect.anything(),
				processing_disclosure_level: expect.anything(),
				processing_confidence_min: expect.anything()
			})
		);
		expect(result.initialCatalogState.filters).not.toHaveProperty('processing_base_method');
		expect(result.catalogAccessNotice).toBeNull();
	});

	it('strips viewer process transparency query params before catalog search', async () => {
		const viewerSession = { access_token: 'cookie-token' } as Session | null;

		const result = (await load(
			makeLoadInput(
				'viewer',
				viewerSession,
				'https://app.test/catalog?processing_base_method=natural'
			)
		)) as {
			initialCatalogState: { filters: Record<string, unknown> };
			catalogAccessNotice: { status: number; deniedParams: string[] } | null;
		};

		expect(mockCreateParchmentServerClient).toHaveBeenCalledWith(expect.anything(), {
			mode: 'session'
		});
		expect(mockCatalogList).toHaveBeenCalledWith(
			expect.not.objectContaining({ processing_base_method: 'natural' })
		);
		expect(result.initialCatalogState.filters).not.toHaveProperty('processing_base_method');
		expect(result.catalogAccessNotice).toMatchObject({
			status: 403,
			deniedParams: ['processing_base_method']
		});
	});

	it('strips advanced sorts from viewer SSR state while preserving public sorts', async () => {
		const advancedResult = (await load(
			makeLoadInput(
				'viewer',
				{ access_token: 'cookie-token' } as Session | null,
				'https://app.test/catalog?sortField=purveyor_score&sortDirection=asc'
			)
		)) as { initialCatalogState: { sortField: string | null; sortDirection: string | null } };

		expect(advancedResult.initialCatalogState).toMatchObject({
			sortField: null,
			sortDirection: null
		});
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.not.objectContaining({ sort: 'purveyor_score' })
		);

		vi.clearAllMocks();
		mockCatalogList.mockResolvedValue({
			data: { data: catalogRows, pagination: { total: 42 } }
		});
		const publicResult = (await load(
			makeLoadInput(
				'viewer',
				null,
				'https://app.test/catalog?sortField=score_value&sortDirection=asc'
			)
		)) as { initialCatalogState: { sortField: string | null; sortDirection: string | null } };

		expect(publicResult.initialCatalogState).toMatchObject({
			sortField: 'score_value',
			sortDirection: 'asc'
		});
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.objectContaining({ sort: 'score_value', order: 'asc' })
		);
	});

	it('strips member-only freshness filters from viewer SSR state', async () => {
		const result = (await load(
			makeLoadInput(
				'viewer',
				{ access_token: 'cookie-token' } as Session | null,
				'https://app.test/catalog?stocked_date=2026-07-15&stocked_days=7&country=Ethiopia'
			)
		)) as { initialCatalogState: { filters: Record<string, unknown> } };

		expect(result.initialCatalogState.filters).toEqual({ country: ['Ethiopia'] });
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.not.objectContaining({ stockedDate: '2026-07-15', stockedDays: 7 })
		);
	});

	it('keeps the price range for a signed-in free account and still strips its score range', async () => {
		const result = (await load(
			makeLoadInput(
				'viewer',
				{ access_token: 'cookie-token' } as Session | null,
				'https://app.test/catalog?price_per_lb_min=8&price_per_lb_max=12&score_value_min=86'
			)
		)) as {
			initialCatalogState: { filters: Record<string, unknown> };
			catalogAccess: { canUsePriceRanges: boolean; canUsePriceScoreRanges: boolean };
		};

		expect(result.catalogAccess).toMatchObject({
			canUsePriceRanges: true,
			canUsePriceScoreRanges: false
		});
		expect(result.initialCatalogState.filters).toEqual({ cost_lb: { min: '8', max: '12' } });
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.objectContaining({ pricePerLbMin: 8, pricePerLbMax: 12 })
		);
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.not.objectContaining({ scoreValueMin: 86 })
		);
	});

	it('strips the price range for anonymous visitors', async () => {
		const result = (await load(
			makeLoadInput('viewer', null, 'https://app.test/catalog?price_per_lb_max=8&country=Kenya')
		)) as {
			initialCatalogState: { filters: Record<string, unknown> };
			catalogAccess: { canUsePriceRanges: boolean };
		};

		expect(result.catalogAccess.canUsePriceRanges).toBe(false);
		expect(result.initialCatalogState.filters).toEqual({ country: ['Kenya'] });
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.not.objectContaining({ pricePerLbMax: 8 })
		);
	});

	it('strips the standardized variety, species and drying filters for free accounts and passes them for members', async () => {
		const url =
			'https://app.test/catalog?variety_code=bourbon&variety_code=gesha&species_code=arabica&drying_method_code=raised_bed&country=Kenya';

		const viewer = (await load(
			makeLoadInput('viewer', { access_token: 'cookie-token' } as Session | null, url)
		)) as {
			initialCatalogState: { filters: Record<string, unknown> };
			catalogAccessNotice: { deniedParams: string[] } | null;
		};
		expect(viewer.initialCatalogState.filters).toEqual({ country: ['Kenya'] });
		expect(viewer.catalogAccessNotice?.deniedParams).toEqual(
			expect.arrayContaining(['variety_code', 'species_code', 'drying_method_code'])
		);
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.not.objectContaining({ varietyCode: expect.anything() })
		);

		const member = (await load(
			makeLoadInput('member', { access_token: 'cookie-token' } as Session | null, url)
		)) as { initialCatalogState: { filters: Record<string, unknown> } };
		expect(member.initialCatalogState.filters).toEqual({
			country: ['Kenya'],
			variety_code: ['bourbon', 'gesha'],
			species_code: ['arabica'],
			drying_method_code: ['raised_bed']
		});
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.objectContaining({
				varietyCode: ['bourbon', 'gesha'],
				speciesCode: ['arabica'],
				dryingMethodCode: ['raised_bed']
			})
		);
	});

	it('shows the catalog without a variety code Parchment does not recognize, and says so', async () => {
		mockCatalogList
			.mockResolvedValueOnce({
				data: undefined,
				error: { error: { code: 'invalid_query', message: 'Unknown varietyCode "not_a_variety".' } }
			})
			.mockResolvedValueOnce({
				data: { data: [], pagination: { total: 85 } }
			});

		const result = (await load(
			makeLoadInput(
				'member',
				{ access_token: 'cookie-token' } as Session | null,
				'https://app.test/catalog?variety_code=not_a_variety&country=Kenya'
			)
		)) as {
			initialCatalogState: { filters: Record<string, unknown> };
			unrecognizedCodeFilters: boolean;
			pagination: { total: number };
		};

		expect(result.unrecognizedCodeFilters).toBe(true);
		expect(result.initialCatalogState.filters).toEqual({ country: ['Kenya'] });
		expect(result.pagination.total).toBe(85);
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.not.objectContaining({ varietyCode: expect.anything() })
		);
	});

	it('keeps the recognized codes and other filters when one code in a link is not recognized', async () => {
		mockCatalogList
			.mockResolvedValueOnce({
				data: undefined,
				error: {
					error: {
						code: 'invalid_query',
						message: 'Unknown dryingMethodCode "sun_table": use a code from /v1/catalog/taxonomies'
					}
				}
			})
			.mockResolvedValueOnce({
				data: { data: [], pagination: { total: 7 } }
			});

		const result = (await load(
			makeLoadInput(
				'member',
				{ access_token: 'cookie-token' } as Session | null,
				'https://app.test/catalog?variety_code=gesha&species_code=arabica&drying_method_code=Sun_Table&drying_method_code=raised_bed&country=Kenya'
			)
		)) as {
			initialCatalogState: { filters: Record<string, unknown> };
			unrecognizedCodeFilters: boolean;
			pagination: { total: number };
		};

		expect(result.unrecognizedCodeFilters).toBe(true);
		expect(result.initialCatalogState.filters).toEqual({
			country: ['Kenya'],
			variety_code: ['gesha'],
			species_code: ['arabica'],
			drying_method_code: ['raised_bed']
		});
		expect(result.pagination.total).toBe(7);
		expect(mockCatalogList).toHaveBeenCalledTimes(2);
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.objectContaining({
				varietyCode: ['gesha'],
				speciesCode: ['arabica'],
				dryingMethodCode: ['raised_bed']
			})
		);
	});

	it('drops unrecognized codes from each standardized filter Parchment reports in turn', async () => {
		const unknown = (message: string) => ({
			data: undefined,
			error: { error: { code: 'invalid_query', message } }
		});
		mockCatalogList
			.mockResolvedValueOnce(
				unknown('Unknown varietyCode "old_variety": use a code from /v1/catalog/taxonomies')
			)
			.mockResolvedValueOnce(
				unknown('Unknown speciesCode "old_species": use a code from /v1/catalog/taxonomies')
			)
			.mockResolvedValueOnce({
				data: { data: [], pagination: { total: 3 } }
			});

		const result = (await load(
			makeLoadInput(
				'member',
				{ access_token: 'cookie-token' } as Session | null,
				'https://app.test/catalog?variety_code=old_variety&species_code=old_species&drying_method_code=patio'
			)
		)) as {
			initialCatalogState: { filters: Record<string, unknown> };
			unrecognizedCodeFilters: boolean;
		};

		expect(result.unrecognizedCodeFilters).toBe(true);
		expect(result.initialCatalogState.filters).toEqual({ drying_method_code: ['patio'] });
		expect(mockCatalogList).toHaveBeenCalledTimes(3);
	});

	it('fails the page when Parchment keeps rejecting codes after every standardized filter was retried', async () => {
		mockCatalogList.mockResolvedValue({
			data: undefined,
			error: {
				error: {
					code: 'invalid_query',
					message: 'Unknown varietyCode "old_variety": use a code from /v1/catalog/taxonomies'
				}
			}
		});

		await expect(
			load(
				makeLoadInput(
					'member',
					{ access_token: 'cookie-token' } as Session | null,
					'https://app.test/catalog?variety_code=old_variety'
				)
			)
		).rejects.toThrow('Unknown varietyCode');
		// Once, then once more for each of the six filters whose codes are checked.
		expect(mockCatalogList).toHaveBeenCalledTimes(7);
	});

	describe('flavor filters', () => {
		const LINK =
			'https://app.test/catalog?country=Kenya&flavor_group=berry&flavor_note=berry&flavor_note=Lemon';
		type Loaded = {
			initialCatalogState: { filters: Record<string, unknown> };
			catalogAccessNotice: { message: string; deniedParams: string[] } | null;
			catalogSchemaUnavailable: unknown;
			flavorFiltersUnavailable: boolean;
			unrecognizedCodeFilters: boolean;
			pagination: { total: number };
		};
		const open = async (role: 'viewer' | 'member', signedIn = true) =>
			(await load(
				makeLoadInput(role, signedIn ? ({ access_token: 'cookie' } as Session) : null, LINK)
			)) as unknown as Loaded;
		const ok = { data: { data: [], pagination: { total: 85 } } };

		it('passes a group and a note with the same code apart for members', async () => {
			mockCatalogList.mockResolvedValue(ok);
			const loaded = await open('member');
			expect(loaded.initialCatalogState.filters).toEqual({
				country: ['Kenya'],
				flavor_group: ['berry'],
				flavor_note: ['berry', 'lemon']
			});
			expect(mockCatalogList).toHaveBeenLastCalledWith(
				expect.objectContaining({ flavorGroup: ['berry'], flavorNote: ['berry', 'lemon'] })
			);
		});

		it.each([
			['a visitor', false, 'Filtering by flavor requires a member account.'],
			['a free account', true, 'Filtering by flavor is available to members.']
		])('drops them for %s and says why', async (_who, signedIn, message) => {
			mockCatalogList.mockResolvedValue(ok);
			const loaded = await open('viewer', signedIn);
			expect(loaded.initialCatalogState.filters).toEqual({ country: ['Kenya'] });
			expect(loaded.catalogAccessNotice).toMatchObject({
				message,
				deniedParams: ['flavor_note', 'flavor_group']
			});
			for (const param of ['flavorNote', 'flavorGroup']) {
				expect(mockCatalogList.mock.lastCall?.[0]).not.toHaveProperty(param);
			}
		});

		it('shows the catalog without them while Parchment has no flavor notes', async () => {
			mockCatalogList
				.mockResolvedValueOnce({
					data: undefined,
					error: {
						error: { code: 'schema_unavailable', message: 'Flavor notes are not available yet.' }
					}
				})
				.mockResolvedValue(ok);
			const loaded = await open('member');
			expect(loaded.flavorFiltersUnavailable).toBe(true);
			expect(loaded.catalogSchemaUnavailable).toBeNull();
			expect(loaded.initialCatalogState.filters).toEqual({ country: ['Kenya'] });
			expect(loaded.pagination.total).toBe(85);
		});

		it('drops only the flavor Parchment does not recognize', async () => {
			mockCatalogList
				.mockResolvedValueOnce({
					data: undefined,
					error: {
						error: {
							code: 'invalid_query',
							message: 'Unknown flavorNote "lemon": use a code from /v1/catalog/flavor-notes'
						}
					}
				})
				.mockResolvedValue(ok);
			const loaded = await open('member');
			expect(loaded.unrecognizedCodeFilters).toBe(true);
			expect(loaded.initialCatalogState.filters).toMatchObject({
				flavor_group: ['berry'],
				flavor_note: ['berry']
			});
		});
	});

	describe('fermentation time filter', () => {
		const LINK =
			'https://app.test/catalog?country=Kenya&fermentation_time=under_1_day&fermentation_time=overnight';
		type Loaded = {
			initialCatalogState: { filters: Record<string, unknown> };
			catalogAccessNotice: { deniedParams: string[] } | null;
			unrecognizedCodeFilters: boolean;
		};
		const open = async (role: 'viewer' | 'member', signedIn = true) =>
			(await load(
				makeLoadInput(role, signedIn ? ({ access_token: 'cookie' } as Session) : null, LINK)
			)) as unknown as Loaded;
		const ok = { data: { data: [], pagination: { total: 85 } } };

		it('passes the choices for members and drops only one Parchment does not know', async () => {
			mockCatalogList
				.mockResolvedValueOnce({
					data: undefined,
					error: {
						error: {
							code: 'invalid_query',
							message:
								'Unknown fermentationTime "overnight": use under_1_day, 1_to_3_days, 3_days_or_more'
						}
					}
				})
				.mockResolvedValue(ok);
			const loaded = await open('member');
			expect(mockCatalogList.mock.calls[0][0]).toMatchObject({
				fermentationTime: ['under_1_day', 'overnight']
			});
			expect(loaded.unrecognizedCodeFilters).toBe(true);
			expect(loaded.initialCatalogState.filters).toEqual({
				country: ['Kenya'],
				fermentation_time: ['under_1_day']
			});
		});

		it.each([
			['a visitor', false],
			['a free account', true]
		])('drops them for %s and says so', async (_who, signedIn) => {
			mockCatalogList.mockResolvedValue(ok);
			const loaded = await open('viewer', signedIn);
			expect(loaded.initialCatalogState.filters).toEqual({ country: ['Kenya'] });
			expect(loaded.catalogAccessNotice?.deniedParams).toEqual(['fermentation_time']);
			expect(mockCatalogList.mock.lastCall?.[0]).not.toHaveProperty('fermentationTime');
		});
	});

	it('lists out-of-stock coffees too when the link asks for them', async () => {
		const result = (await load(
			makeLoadInput('viewer', null, 'https://app.test/catalog?stocked=all')
		)) as { initialCatalogState: { includeUnstocked?: boolean } };

		expect(result.initialCatalogState.includeUnstocked).toBe(true);
		expect(mockCatalogList).toHaveBeenLastCalledWith(expect.objectContaining({ stocked: 'all' }));
	});

	it('strips the grade and quality filters for free accounts, says so, and passes them for members', async () => {
		const url =
			'https://app.test/catalog?grade_code=KE:AA&peaberry=true&lab_analyzed=true&screen_min=15&screen_max=18&include_unknown_screen=true&moisture_max=11.5&score_protocol=sca_2004&country=Kenya';

		const viewer = (await load(
			makeLoadInput('viewer', { access_token: 'cookie-token' } as Session | null, url)
		)) as {
			initialCatalogState: { filters: Record<string, unknown> };
			catalogAccessNotice: { message: string; deniedParams: string[] } | null;
		};
		expect(viewer.initialCatalogState.filters).toEqual({ country: ['Kenya'] });
		expect(viewer.catalogAccessNotice?.deniedParams).toEqual([
			'grade_code',
			'peaberry',
			'lab_analyzed',
			'screen_min',
			'screen_max',
			'include_unknown_screen',
			'moisture_max',
			'score_protocol'
		]);
		expect(viewer.catalogAccessNotice?.message).toBe(
			'Grade, certification, farm, elevation, and other detail filters are available to members and customer API keys.'
		);
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.not.objectContaining({ gradeCode: expect.anything() })
		);
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.not.objectContaining({ peaberry: expect.anything() })
		);

		const member = (await load(
			makeLoadInput('member', { access_token: 'cookie-token' } as Session | null, url)
		)) as {
			initialCatalogState: { filters: Record<string, unknown> };
			catalogAccessNotice: unknown;
		};
		expect(member.catalogAccessNotice).toBeNull();
		expect(member.initialCatalogState.filters).toEqual({
			country: ['Kenya'],
			grade_code: ['KE:AA'],
			peaberry: true,
			lab_analyzed: true,
			screen_size: { min: '15', max: '18', includeUnknown: true },
			moisture_max: 11.5,
			score_protocol: 'sca_2004'
		});
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.objectContaining({
				gradeCode: ['KE:AA'],
				peaberry: 'true',
				labAnalyzed: 'true',
				screenMin: 15,
				screenMax: 18,
				includeUnknownScreen: 'true',
				moistureMax: 11.5,
				scoreProtocol: 'sca_2004'
			})
		);
	});

	it('strips certification and farm filters for a free account or visitor, and passes them for members', async () => {
		const url =
			'https://app.test/catalog?certification=Organic&certification=Fair%20Trade&grower=La%20Esperanza&grower_match=exact&grower_country=Colombia&country=Kenya';
		type Loaded = {
			initialCatalogState: { filters: Record<string, unknown> };
			catalogAccessNotice: { deniedParams: string[] } | null;
		};
		const session = { access_token: 'cookie-token' } as Session | null;

		for (const visitor of [session, null]) {
			const loaded = (await load(makeLoadInput('viewer', visitor, url))) as Loaded;
			expect(loaded.initialCatalogState.filters).toEqual({ country: ['Kenya'] });
			expect(loaded.catalogAccessNotice?.deniedParams).toEqual(['certification', 'grower']);
			const sent = mockCatalogList.mock.calls.at(-1)?.[0];
			for (const param of ['certification', 'grower', 'growerMatch', 'growerCountry']) {
				expect(sent).not.toHaveProperty(param);
			}
		}

		const member = (await load(makeLoadInput('member', session, url))) as Loaded;
		expect(member.catalogAccessNotice).toBeNull();
		expect(member.initialCatalogState.filters).toEqual({
			country: ['Kenya'],
			certification: ['Organic', 'Fair Trade'],
			grower: { name: 'La Esperanza', exact: true, countries: ['Colombia'] }
		});
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.objectContaining({
				certification: ['Organic', 'Fair Trade'],
				grower: 'La Esperanza',
				growerMatch: 'exact',
				growerCountry: ['Colombia']
			})
		);
	});

	it('ends a cup score order from a link when its protocol was stripped', async () => {
		type Loaded = {
			initialCatalogState: { sortField: string | null; sortDirection: string | null };
		};
		const sorted = 'https://app.test/catalog?sortField=score_value&sortDirection=desc';
		const session = { access_token: 'cookie-token' } as Session | null;

		const viewer = (await load(
			makeLoadInput('viewer', session, `${sorted}&score_protocol=sca_2004`)
		)) as Loaded;
		expect(viewer.initialCatalogState.sortField).toBeNull();
		expect(viewer.initialCatalogState.sortDirection).toBeNull();
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.not.objectContaining({ sort: expect.anything() })
		);

		const member = (await load(
			makeLoadInput('member', session, `${sorted}&score_protocol=sca_2004`)
		)) as Loaded;
		expect(member.initialCatalogState.sortField).toBe('score_value');
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.objectContaining({ sort: 'score_value', scoreProtocol: 'sca_2004' })
		);

		// An older link that never named a protocol keeps the order it asked for.
		const older = (await load(makeLoadInput('viewer', session, sorted))) as Loaded;
		expect(older.initialCatalogState.sortField).toBe('score_value');
	});

	it('strips premium discovery filters and sorts from viewer SSR state', async () => {
		const result = (await load(
			makeLoadInput(
				'viewer',
				{ access_token: 'cookie-token' } as Session | null,
				'https://app.test/catalog?type=Importer+A&grade=1800&appearance=clean&sortField=type&sortDirection=asc&country=Ethiopia'
			)
		)) as {
			initialCatalogState: {
				filters: Record<string, unknown>;
				sortField: string | null;
				sortDirection: string | null;
			};
			catalogAccessNotice: { status: number; message: string; deniedParams: string[] } | null;
		};

		expect(result.initialCatalogState).toMatchObject({
			filters: { country: ['Ethiopia'] },
			sortField: null,
			sortDirection: null
		});
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.not.objectContaining({
				type: 'Importer A',
				grade: '1800',
				appearance: 'clean',
				sort: 'type'
			})
		);
		expect(result.catalogAccessNotice).toMatchObject({
			status: 403,
			message:
				'Some requested catalog filters or sorts are available to members and customer API keys.',
			deniedParams: ['type', 'grade', 'appearance', 'sort']
		});
	});

	it('preserves premium discovery filters and sorts for any paid app subscription', async () => {
		for (const role of ['member', 'admin'] as const) {
			vi.clearAllMocks();
			mockCatalogList.mockResolvedValue({
				data: { data: catalogRows, pagination: { total: 42 } }
			});
			const result = (await load(
				makeLoadInput(
					role,
					{ access_token: 'cookie-token' } as Session | null,
					'https://app.test/catalog?type=Importer+A&grade=1800&appearance=clean&sortField=type&sortDirection=asc'
				)
			)) as {
				initialCatalogState: {
					filters: Record<string, unknown>;
					sortField: string | null;
				};
			};

			expect(result.initialCatalogState).toMatchObject({
				filters: { type: 'Importer A', grade: '1800', appearance: 'clean' },
				sortField: 'type'
			});
			expect(mockCatalogList).toHaveBeenLastCalledWith(
				expect.objectContaining({
					type: 'Importer A',
					grade: '1800',
					appearance: 'clean',
					sort: 'type',
					order: 'asc'
				})
			);
		}
	});

	it('lets member and admin SSR previews pass process transparency query params to catalog search', async () => {
		for (const role of ['member', 'admin'] as const) {
			vi.clearAllMocks();
			mockCatalogList.mockResolvedValue({
				data: {
					data: catalogRows,
					pagination: { total: 42 }
				}
			});
			mockCreateParchmentServerClient.mockResolvedValue({
				catalog: {
					list: mockCatalogList,
					originPriceStats: vi
						.fn()
						.mockResolvedValue({ data: { originPriceStats: [] }, error: null })
				}
			});
			const session = { access_token: 'cookie-token' } as Session | null;

			const result = (await load(
				makeLoadInput(
					role,
					session,
					'https://app.test/catalog?processing_base_method=natural&fermentation_type=anaerobic&process_additive=fruit&has_additives=true&processing_disclosure_level=high_detail&processing_confidence_min=0.8'
				)
			)) as { catalogAccess: { canUseProcessFacets: boolean }; catalogAccessNotice: null };

			expect(mockCreateParchmentServerClient).toHaveBeenCalledWith(expect.anything(), {
				mode: 'session'
			});
			expect(mockCatalogList).toHaveBeenCalledWith(
				expect.objectContaining({
					processing_base_method: 'natural',
					fermentation_type: 'anaerobic',
					process_additive: 'fruit',
					has_additives: 'true',
					processing_disclosure_level: 'high_detail',
					processing_confidence_min: 0.8
				})
			);
			expect(result.catalogAccess.canUseProcessFacets).toBe(true);
			expect(result.catalogAccessNotice).toBeNull();
		}
	});

	it('returns a controlled catalog schema unavailable response instead of throwing SSR 500', async () => {
		const memberSession = { access_token: 'cookie-token' } as Session | null;
		mockCatalogList.mockRejectedValue(
			new MockCatalogSchemaUnavailableError('Structured process filters are unavailable.')
		);

		const result = (await load(
			makeLoadInput(
				'member',
				memberSession,
				'https://app.test/catalog?processing_base_method=natural'
			)
		)) as {
			data: Array<Record<string, unknown>>;
			trainingData: Array<Record<string, unknown>>;
			catalogSchemaUnavailable: { message: string } | null;
			pagination: { total: number; totalPages: number };
		};

		expect(result.catalogSchemaUnavailable).toEqual({
			message: 'Structured process filters are unavailable.'
		});
		expect(result.data).toEqual([]);
		expect(result.trainingData).toEqual([]);
		expect(result.pagination).toMatchObject({ total: 0, totalPages: 0 });
	});

	it('routes the SDK 503 schema-unavailable error body into the controlled fallback', async () => {
		const memberSession = { access_token: 'cookie-token' } as Session | null;
		// openapi-fetch resolves non-2xx responses as `{ error: <body> }` rather than
		// rejecting, so the load must translate the parsed 503 body, not just catch throws.
		// Parchment's real 503 envelope is `{ error: { code, message } }` (see
		// parchment-api app.ts), not a flat `{ error: string }`.
		mockCatalogList.mockResolvedValue({
			error: {
				error: {
					code: 'schema_unavailable',
					message: 'Structured process filters are unavailable.'
				}
			}
		});

		const result = (await load(
			makeLoadInput(
				'member',
				memberSession,
				'https://app.test/catalog?processing_base_method=natural'
			)
		)) as {
			data: Array<Record<string, unknown>>;
			trainingData: Array<Record<string, unknown>>;
			catalogSchemaUnavailable: { message: string } | null;
			pagination: { total: number; totalPages: number };
		};

		expect(result.catalogSchemaUnavailable).toEqual({
			message: 'Structured process filters are unavailable.'
		});
		expect(result.data).toEqual([]);
		expect(result.trainingData).toEqual([]);
		expect(result.pagination).toMatchObject({ total: 0, totalPages: 0 });
	});

	it('routes the legacy flat schema-unavailable error body into the controlled fallback', async () => {
		const memberSession = { access_token: 'cookie-token' } as Session | null;
		// Backward-compatibility: earlier/flat `{ error: 'Catalog schema unavailable' }`
		// bodies must still resolve to the controlled fallback.
		mockCatalogList.mockResolvedValue({
			error: {
				error: 'Catalog schema unavailable',
				message: 'Structured process filters are unavailable.'
			}
		});

		const result = (await load(
			makeLoadInput(
				'member',
				memberSession,
				'https://app.test/catalog?processing_base_method=natural'
			)
		)) as {
			data: Array<Record<string, unknown>>;
			trainingData: Array<Record<string, unknown>>;
			catalogSchemaUnavailable: { message: string } | null;
			pagination: { total: number; totalPages: number };
		};

		expect(result.catalogSchemaUnavailable).toEqual({
			message: 'Structured process filters are unavailable.'
		});
		expect(result.data).toEqual([]);
		expect(result.trainingData).toEqual([]);
		expect(result.pagination).toMatchObject({ total: 0, totalPages: 0 });
	});

	it('keeps the catalog page renderable when Parchment configuration is unavailable', async () => {
		const error = new Error('PARCHMENT_API_BASE_URL is not configured.');
		error.name = 'ParchmentConfigError';
		mockCreateParchmentServerClient.mockRejectedValue(error);

		const result = (await load(makeLoadInput('viewer', null))) as {
			data: Array<Record<string, unknown>>;
			trainingData: Array<Record<string, unknown>>;
			catalogSchemaUnavailable: { message: string } | null;
			pagination: { total: number; totalPages: number };
		};

		expect(result.catalogSchemaUnavailable).toEqual({
			message: 'PARCHMENT_API_BASE_URL is not configured.'
		});
		expect(result.data).toEqual([]);
		expect(result.trainingData).toEqual([]);
		expect(result.pagination).toMatchObject({ total: 0, totalPages: 0 });
	});

	it('lets member SSR previews use the internal catalog visibility policy', async () => {
		const memberSession = { access_token: 'cookie-token' } as Session | null;

		await load(
			makeLoadInput('member', memberSession, 'https://app.test/catalog?showWholesale=true')
		);

		expect(mockCreateParchmentServerClient).toHaveBeenCalledWith(expect.anything(), {
			mode: 'session'
		});
		expect(mockCatalogList).toHaveBeenCalledWith(
			expect.objectContaining({
				stocked: 'true',
				showWholesale: 'true',
				wholesaleOnly: 'false'
			})
		);
	});

	it('sources member origin price stats from Parchment for the member-visible scope', async () => {
		const memberSession = { access_token: 'cookie-token' } as Session | null;
		mockCatalogOriginPriceStats.mockResolvedValue({
			data: {
				originPriceStats: [
					{
						origin: 'Colombia',
						median: 9,
						q1: 8,
						q3: 10,
						min: 8,
						max: 10,
						sample_size: 3,
						supplier_count: 3
					}
				]
			},
			error: null
		});

		const result = (await load(
			makeLoadInput('member', memberSession, 'https://app.test/catalog')
		)) as {
			originPriceStats: Promise<Array<{ origin: string; median: number; sample_size: number }>>;
		};

		// The neutral catalog scope includes all coffees by default.
		const statsQuery = mockCatalogOriginPriceStats.mock.calls[0][0];
		expect(statsQuery).toMatchObject({ showWholesale: 'true' });
		expect(statsQuery).not.toHaveProperty('wholesaleOnly');
		expect(await result.originPriceStats).toEqual([
			expect.objectContaining({ origin: 'Colombia', median: 9, sample_size: 3 })
		]);
	});

	it('preserves hobbyist-only scope for SSR origin price stats', async () => {
		const result = (await load(
			makeLoadInput('viewer', null, 'https://app.test/catalog?showWholesale=false')
		)) as { originPriceStats: Promise<unknown[]> };

		expect(mockCatalogOriginPriceStats).toHaveBeenCalledWith({ showWholesale: 'false' });
		await result.originPriceStats;
	});

	it('forwards the wholesale view param to Parchment when wholesale rows are visible', async () => {
		const memberSession = { access_token: 'cookie-token' } as Session | null;
		mockCatalogOriginPriceStats.mockResolvedValue({
			data: {
				originPriceStats: [
					{
						origin: 'Honduras',
						median: 8,
						q1: 5,
						q3: 12,
						min: 4,
						max: 14,
						sample_size: 6,
						supplier_count: 6
					}
				]
			},
			error: null
		});

		const result = (await load(
			makeLoadInput('member', memberSession, 'https://app.test/catalog?showWholesale=true')
		)) as {
			originPriceStats: Promise<Array<{ origin: string; median: number; sample_size: number }>>;
		};

		expect(mockCatalogOriginPriceStats).toHaveBeenCalledWith(
			expect.objectContaining({ showWholesale: 'true' })
		);
		expect(mockCatalogOriginPriceStats.mock.calls[0][0]).not.toHaveProperty('wholesaleOnly');
		expect(await result.originPriceStats).toEqual([
			expect.objectContaining({ origin: 'Honduras', median: 8, sample_size: 6 })
		]);
	});

	it('forwards wholesaleOnly to Parchment on member wholesale-only catalog loads', async () => {
		const memberSession = { access_token: 'cookie-token' } as Session | null;
		mockCatalogOriginPriceStats.mockResolvedValue({
			data: {
				originPriceStats: [
					{
						origin: 'Honduras',
						median: 5,
						q1: 4,
						q3: 6,
						min: 4,
						max: 6,
						sample_size: 3,
						supplier_count: 3
					}
				]
			},
			error: null
		});

		const result = (await load(
			makeLoadInput(
				'member',
				memberSession,
				'https://app.test/catalog?showWholesale=true&wholesaleOnly=true'
			)
		)) as {
			originPriceStats: Promise<Array<{ origin: string; median: number; sample_size: number }>>;
		};

		expect(mockCatalogList).toHaveBeenCalledWith(
			expect.objectContaining({ showWholesale: 'true', wholesaleOnly: 'true' })
		);
		expect(mockCatalogOriginPriceStats).toHaveBeenCalledWith(
			expect.objectContaining({ showWholesale: 'true', wholesaleOnly: 'true' })
		);
		expect(await result.originPriceStats).toEqual([
			expect.objectContaining({ origin: 'Honduras', median: 5, sample_size: 3 })
		]);
	});
});

describe('/catalog tracked lots and brief matches', () => {
	it('returns empty trackedLotIds and briefMatchSummaries for unauthenticated load', async () => {
		const result = (await load(makeLoadInput('viewer', null))) as {
			trackedLotIds: Promise<number[]>;
			briefMatchSummaries: Promise<unknown[]>;
		};

		expect(await result.trackedLotIds).toEqual([]);
		expect(await result.briefMatchSummaries).toEqual([]);
		// Member enrichment is never invoked for an anonymous load, so no user-specific
		// data can enter the public (streamed) render.
		expect(mockGetTrackedLotIds).not.toHaveBeenCalled();
		expect(mockGetActiveSourcingBriefMatches).not.toHaveBeenCalled();
	});

	it('fetches tracked lot IDs and canonical brief matches for a ppiAccess viewer', async () => {
		const session = { access_token: 'ppi-token' } as Session | null;
		const principal = { isAuthenticated: true as const, userId: 'ppi-user-1', ppiAccess: true };
		mockGetTrackedLotIds.mockResolvedValue([10, 42]);
		mockGetActiveSourcingBriefMatches.mockResolvedValue([
			{
				briefId: 'ppi-brief',
				briefName: 'PPI brief',
				criteria: { version: 1, country: 'Kenya' },
				totalMatchCount: 1,
				matchingIds: [1]
			}
		]);

		const result = (await load(makeLoadInputWithPrincipal('viewer', session, principal))) as {
			trackedLotIds: Promise<number[]>;
			briefMatchSummaries: Promise<unknown[]>;
		};

		expect(mockGetTrackedLotIds).toHaveBeenCalledWith(
			expect.objectContaining({ catalog: expect.anything() })
		);
		expect(await result.trackedLotIds).toEqual([10, 42]);
		expect(mockGetActiveSourcingBriefMatches).toHaveBeenCalledWith(
			expect.objectContaining({ catalog: expect.anything() }),
			10
		);
		await expect(result.briefMatchSummaries).resolves.toEqual([
			expect.objectContaining({ briefId: 'ppi-brief', matchingIds: [1] })
		]);
	});

	it('does not fetch sourcing enrichment for an authenticated viewer without entitlement', async () => {
		const session = { access_token: 'viewer-token' } as Session | null;
		const principal = {
			isAuthenticated: true as const,
			userId: 'viewer-user-1',
			ppiAccess: false
		};

		const result = (await load(makeLoadInputWithPrincipal('viewer', session, principal))) as {
			trackedLotIds: Promise<number[]>;
			briefMatchSummaries: Promise<unknown[]>;
		};

		expect(mockGetTrackedLotIds).not.toHaveBeenCalled();
		expect(mockGetActiveSourcingBriefMatches).not.toHaveBeenCalled();
		await expect(result.trackedLotIds).resolves.toEqual([]);
		await expect(result.briefMatchSummaries).resolves.toEqual([]);
	});

	it('fetches tracked lot IDs and brief match summaries for a member', async () => {
		const session = { access_token: 'member-token' } as Session | null;
		const principal = {
			isAuthenticated: true as const,
			userId: 'member-user-1',
			ppiAccess: false
		};
		mockGetTrackedLotIds.mockResolvedValue([7]);
		mockGetActiveSourcingBriefMatches.mockResolvedValue([
			{
				briefId: 'b1',
				briefName: 'Ethiopia brief',
				criteria: { version: 1, country: 'Ethiopia' },
				totalMatchCount: 1,
				matchingIds: [1]
			}
		]);

		const result = (await load(makeLoadInputWithPrincipal('member', session, principal))) as {
			trackedLotIds: Promise<number[]>;
			briefMatchSummaries: Promise<Array<{ briefId: string; briefName: string }>>;
		};

		expect(mockGetTrackedLotIds).toHaveBeenCalledWith(
			expect.objectContaining({ catalog: expect.anything() })
		);
		expect(await result.trackedLotIds).toEqual([7]);
		const briefMatchSummaries = await result.briefMatchSummaries;
		expect(mockGetActiveSourcingBriefMatches).toHaveBeenCalledWith(
			expect.objectContaining({ catalog: expect.anything() }),
			10
		);
		expect(briefMatchSummaries).toHaveLength(1);
		expect(briefMatchSummaries[0].briefName).toBe('Ethiopia brief');
	});

	it('streams canonical brief IDs independently of a deep-link catalog read', async () => {
		const session = { access_token: 'member-token' } as Session | null;
		const principal = {
			isAuthenticated: true as const,
			userId: 'member-user-1',
			ppiAccess: false
		};
		mockCatalogList
			.mockResolvedValueOnce({
				data: {
					data: catalogRows,
					pagination: { total: 42 }
				}
			})
			.mockResolvedValueOnce({
				data: {
					data: [
						{
							id: 99,
							name: 'Deep Link Coffee',
							country: 'Colombia',
							public_coffee: true,
							wholesale: false,
							stocked: false
						}
					],
					pagination: { total: 1 }
				}
			});
		mockGetActiveSourcingBriefMatches.mockResolvedValue([
			{
				briefId: 'b1',
				briefName: 'Colombia brief',
				criteria: { version: 1, country: 'Colombia' },
				totalMatchCount: 1,
				matchingIds: [99]
			}
		]);

		const result = (await load(
			makeLoadInputWithPrincipal(
				'member',
				session,
				principal,
				'https://app.test/catalog?coffee=99&country=Ethiopia'
			)
		)) as {
			briefMatchSummaries: Promise<Array<{ briefId: string; matchingIds: number[] }>>;
		};

		await expect(result.briefMatchSummaries).resolves.toEqual([
			expect.objectContaining({ briefId: 'b1', matchingIds: [99] })
		]);
		expect(mockGetActiveSourcingBriefMatches).toHaveBeenCalledWith(
			expect.objectContaining({ catalog: expect.anything() }),
			10
		);
	});

	it('still returns catalog rows when a member enrichment source rejects (degraded, not blank)', async () => {
		const session = { access_token: 'member-token' } as Session | null;
		const principal = {
			isAuthenticated: true as const,
			userId: 'member-user-1',
			ppiAccess: false
		};
		// Both member enrichment sources fail; the critical rows must still return and
		// the streamed enrichment must degrade to empty rather than blanking the page.
		mockGetTrackedLotIds.mockRejectedValue(new Error('tracked lots unavailable'));
		mockGetActiveSourcingBriefMatches.mockRejectedValue(new Error('briefs unavailable'));
		mockCatalogOriginPriceStats.mockRejectedValue(new Error('origin stats unavailable'));

		const result = (await load(makeLoadInputWithPrincipal('member', session, principal))) as {
			data: Array<{ id: number }>;
			trackedLotIds: Promise<number[]>;
			briefMatchSummaries: Promise<unknown[]>;
			originPriceStats: Promise<unknown[]>;
			catalogSchemaUnavailable: unknown;
		};

		// Critical path is intact: rows returned, page not in the schema-unavailable state.
		expect(result.data.map((coffee) => coffee.id)).toEqual([1]);
		expect(result.catalogSchemaUnavailable).toBeNull();
		// Streamed enrichment degrades gracefully. Watchlist failures stay unknown so
		// the client keeps toggle controls disabled instead of showing false negatives.
		expect(await result.trackedLotIds).toBeNull();
		expect(await result.briefMatchSummaries).toEqual([]);
		expect(await result.originPriceStats).toEqual([]);
	});
});

describe('/catalog tracked-only watchlist view', () => {
	it('keeps tracked-only state unknown and skips catalog data when the ID read fails', async () => {
		const session = { access_token: 'ppi-token' } as Session | null;
		const principal = { isAuthenticated: true as const, userId: 'ppi-user-1', ppiAccess: true };
		mockGetTrackedLotIds.mockRejectedValue(new Error('portfolio unavailable'));

		const result = (await load(
			makeLoadInputWithPrincipal(
				'viewer',
				session,
				principal,
				'https://app.test/catalog?tracked=only'
			)
		)) as {
			trackedOnly: boolean;
			trackedLotIds: Promise<number[] | null>;
			data: unknown[];
		};

		expect(result.trackedOnly).toBe(true);
		expect(result.data).toEqual([]);
		expect(await result.trackedLotIds).toBeNull();
		expect(mockCatalogList).not.toHaveBeenCalled();
	});

	it('restricts results to tracked lots including delisted ones for entitled users', async () => {
		const session = { access_token: 'ppi-token' } as Session | null;
		const principal = { isAuthenticated: true as const, userId: 'ppi-user-1', ppiAccess: true };
		mockGetTrackedLotIds.mockResolvedValue([5, 9]);

		const result = (await load(
			makeLoadInputWithPrincipal(
				'viewer',
				session,
				principal,
				'https://app.test/catalog?tracked=only&country=Ethiopia&sortField=name&sortDirection=asc'
			)
		)) as {
			trackedOnly: boolean;
			trackedLotIds: Promise<number[]>;
			initialCatalogState: {
				filters: Record<string, unknown>;
				sortField: string | null;
				sortDirection: string | null;
			};
		};

		expect(mockCreateParchmentServerClient).toHaveBeenCalledWith(expect.anything(), {
			mode: 'session'
		});
		expect(mockCatalogList).toHaveBeenCalledWith(
			expect.objectContaining({
				coffeeIds: '5,9',
				stocked: 'all',
				showWholesale: 'true'
			})
		);
		const trackedQuery = mockCatalogList.mock.calls[0][0] as Record<string, unknown>;
		expect(trackedQuery).not.toHaveProperty('country');
		expect(trackedQuery).not.toHaveProperty('sort');
		expect(trackedQuery).not.toHaveProperty('order');
		expect(result.trackedOnly).toBe(true);
		expect(result.initialCatalogState).toMatchObject({
			filters: {},
			sortField: null,
			sortDirection: null
		});
		expect(await result.trackedLotIds).toEqual([5, 9]);
	});

	it('fetches origin price stats for the forced tracked-only wholesale scope', async () => {
		const session = { access_token: 'ppi-token' } as Session | null;
		const principal = { isAuthenticated: true as const, userId: 'ppi-user-1', ppiAccess: true };
		mockGetTrackedLotIds.mockResolvedValue([5, 9]);

		const result = (await load(
			makeLoadInputWithPrincipal(
				'viewer',
				session,
				principal,
				'https://app.test/catalog?tracked=only'
			)
		)) as { originPriceStats: Promise<unknown[]> };

		await result.originPriceStats;
		expect(mockCatalogOriginPriceStats).toHaveBeenCalledWith({ showWholesale: 'true' });
	});

	it('skips the catalog query entirely when the watchlist is empty', async () => {
		const session = { access_token: 'ppi-token' } as Session | null;
		const principal = { isAuthenticated: true as const, userId: 'ppi-user-1', ppiAccess: true };
		mockGetTrackedLotIds.mockResolvedValue([]);

		const result = (await load(
			makeLoadInputWithPrincipal(
				'viewer',
				session,
				principal,
				'https://app.test/catalog?tracked=only'
			)
		)) as { trackedOnly: boolean; data: unknown[] };

		expect(mockCatalogList).not.toHaveBeenCalled();
		expect(result.trackedOnly).toBe(true);
		expect(result.data).toEqual([]);
	});

	it('ignores the tracked-only param for users without sourcing access', async () => {
		const session = { access_token: 'viewer-token' } as Session | null;
		const principal = {
			isAuthenticated: true as const,
			userId: 'viewer-1',
			ppiAccess: false
		};

		const result = (await load(
			makeLoadInputWithPrincipal(
				'viewer',
				session,
				principal,
				'https://app.test/catalog?tracked=only'
			)
		)) as { trackedOnly: boolean };

		expect(result.trackedOnly).toBe(false);
		expect(mockCatalogList).toHaveBeenCalledWith(expect.objectContaining({ stocked: 'true' }));
	});
});
