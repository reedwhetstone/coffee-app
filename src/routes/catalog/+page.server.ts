import type { PageServerLoad } from './$types';
import type { CatalogListQuery, ParchmentClient, components } from '@purveyors/sdk';
import { toCatalogResourceItem } from '$lib/catalog/catalogResourceItem';
import { CatalogSchemaUnavailableError } from '$lib/data/catalog';
import { resolveCatalogVisibility } from '$lib/server/catalogVisibility';
import { PREMIUM_DISCOVERY_FILTER_KEYS } from '$lib/catalog/accessPolicy';
import { catalogSortAfterFilterChange } from '$lib/catalog/filterModel';
import {
	PROCESS_FACET_FILTER_KEYS,
	createCatalogAccessDeniedNotice,
	getRequestedPremiumDiscoveryParams,
	getRequestedProcessFacetParams,
	resolveCatalogAccessCapabilities,
	type CatalogAccessDeniedNotice
} from '$lib/server/catalogAccess';
import { buildPublicMeta, resolvePublicPageSocialImage } from '$lib/seo/meta';
import { createSchemaService } from '$lib/services/schemaService';
import {
	FLAVOR_FILTER_KEYS,
	LISTED_CODE_FILTER_KEYS,
	catalogUrlStateToSearchState,
	parseCatalogUrlState,
	type CatalogUrlState
} from '$lib/catalog/urlState';
import { toParchmentCatalogQuery, type CatalogQueryValue } from '$lib/catalog/parchmentQuery';
import { isPublicCatalogSortField } from '$lib/catalog/publicQueryContract';
import {
	createParchmentServerClient,
	resolveCatalogCredentialMode
} from '$lib/server/parchmentClient';
import { getTrackedLotIds } from '$lib/server/trackedLots';
import {
	getActiveSourcingBriefMatches,
	type SourcingBriefMatchSummary
} from '$lib/server/parchmentProcurement';

// Watchlist-only view is served as a single page; tracked lists are small.
const TRACKED_VIEW_LIMIT = 200;
type SdkCatalogItem = components['schemas']['CatalogItem'];
// Per-origin price context comes from Parchment's canonical endpoint; its object
// shape is identical to the page component's OriginPriceStats.
type CatalogOriginPriceStats =
	components['schemas']['CatalogOriginPriceStatsResponse']['originPriceStats'];
type CatalogOriginPriceStatsQuery = NonNullable<
	Parameters<ParchmentClient['catalog']['originPriceStats']>[0]
>;
// The BFF first collects coffee-app's stable snake_case URL aliases, then maps
// them to the SDK's generated query names at the upstream request boundary.
type ParchmentCatalogListQuery = CatalogListQuery & {
	showWholesale?: 'true' | 'false';
	wholesaleOnly?: 'true' | 'false';
	origin?: string;
	continent?: string;
	country?: string | string[];
	source?: string | string[];
	processing?: string;
	processing_base_method?: string;
	fermentation_type?: string;
	fermentation_time?: string[];
	process_additive?: string;
	has_additives?: 'true' | 'false';
	processing_disclosure_level?: string;
	processing_confidence_min?: number;
	drying_method_code?: string[];
	variety_code?: string[];
	species_code?: string[];
	flavor_note?: string[];
	flavor_group?: string[];
	grade_code?: string[];
	peaberry?: 'true';
	lab_analyzed?: 'true';
	screen_min?: number;
	screen_max?: number;
	include_unknown_screen?: 'true';
	moisture_max?: number;
	score_protocol?: string;
	certification?: string[];
	grower?: string;
	grower_match?: 'exact';
	grower_country?: string[];
	cultivar_detail?: string;
	type?: string;
	grade?: string;
	appearance?: string;
	name?: string;
	region?: string;
	score_value_min?: number;
	score_value_max?: number;
	price_per_lb_min?: number;
	price_per_lb_max?: number;
	elevation_min_masl?: number;
	elevation_max_masl?: number;
	include_unknown_elevation?: 'true';
	arrival_date?: string;
	stocked_date?: string;
	stocked_days?: number;
	sortField?: string;
	sortDirection?: 'asc' | 'desc';
	ids?: number[];
};

type CatalogListBody = {
	data?: unknown;
	pagination?: {
		total?: number | null;
	};
};

type CatalogListResult = {
	data?: CatalogListBody | unknown[];
	error?: unknown;
};

function parseCatalogDeepLinkCoffeeId(value: string | null): number | null {
	if (!value || !/^\d+$/.test(value)) return null;

	const parsed = Number.parseInt(value, 10);
	return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function buildPagination(state: CatalogUrlState, total: number) {
	const totalPages = total > 0 ? Math.ceil(total / state.pagination.limit) : 0;
	return {
		page: state.pagination.page,
		limit: state.pagination.limit,
		total,
		totalPages,
		hasNext: totalPages > 0 && state.pagination.page < totalPages,
		hasPrev: state.pagination.page > 1
	};
}

function appendStringParam(
	query: ParchmentCatalogListQuery,
	key: keyof ParchmentCatalogListQuery,
	value: string | undefined
): void {
	if (value !== undefined && value !== '') {
		(query as Record<string, unknown>)[key] = value;
	}
}

function appendStringArrayParam(
	query: ParchmentCatalogListQuery,
	key: keyof ParchmentCatalogListQuery,
	value: string[] | undefined
): void {
	if (value && value.length > 0) {
		(query as Record<string, unknown>)[key] = value;
	}
}

function appendNumberParam(
	query: ParchmentCatalogListQuery,
	key: keyof ParchmentCatalogListQuery,
	value: number | undefined
): void {
	if (value !== undefined) {
		(query as Record<string, unknown>)[key] = value;
	}
}

function buildParchmentCatalogQuery(
	state: CatalogUrlState,
	options: {
		stocked: 'true' | 'false' | 'all';
		projection?: 'summary';
		page?: number;
		limit?: number;
		coffeeIds?: number[];
	} = { stocked: 'true' }
): ParchmentCatalogListQuery {
	const searchState = catalogUrlStateToSearchState(state);
	const query: ParchmentCatalogListQuery = {
		page: options.page ?? state.pagination.page,
		limit: options.limit ?? state.pagination.limit,
		stocked: options.stocked,
		...(options.projection ? { projection: options.projection } : {}),
		showWholesale: state.showWholesale ? 'true' : 'false',
		wholesaleOnly: state.wholesaleOnly ? 'true' : 'false'
	};

	appendStringParam(query, 'sortField', searchState.orderBy);
	if (searchState.orderDirection) {
		query.sortDirection = searchState.orderDirection;
	}
	appendStringParam(query, 'origin', searchState.origin);
	appendStringParam(query, 'continent', searchState.continent);
	if (searchState.country !== undefined) {
		query.country = searchState.country;
	}
	appendStringArrayParam(query, 'source', searchState.source);
	appendStringParam(query, 'processing', searchState.processing);
	if (searchState.decaf !== undefined) query.decaf = searchState.decaf ? 'true' : 'false';
	appendStringParam(query, 'processing_base_method', searchState.processingBaseMethod);
	appendStringParam(query, 'fermentation_type', searchState.fermentationType);
	appendStringArrayParam(query, 'fermentation_time', searchState.fermentationTimes);
	appendStringParam(query, 'process_additive', searchState.processAdditive);
	if (searchState.hasAdditives !== undefined) {
		query.has_additives = searchState.hasAdditives ? 'true' : 'false';
	}
	appendStringParam(query, 'processing_disclosure_level', searchState.processingDisclosureLevel);
	appendNumberParam(query, 'processing_confidence_min', searchState.processingConfidenceMin);
	appendStringArrayParam(query, 'drying_method_code', searchState.dryingMethodCodes);
	appendStringArrayParam(query, 'variety_code', searchState.varietyCodes);
	appendStringArrayParam(query, 'species_code', searchState.speciesCodes);
	appendStringArrayParam(query, 'flavor_note', searchState.flavorNotes);
	appendStringArrayParam(query, 'flavor_group', searchState.flavorGroups);
	appendStringArrayParam(query, 'grade_code', searchState.gradeCodes);
	if (searchState.peaberry) query.peaberry = 'true';
	if (searchState.labAnalyzed) query.lab_analyzed = 'true';
	appendNumberParam(query, 'screen_min', searchState.screenMin);
	appendNumberParam(query, 'screen_max', searchState.screenMax);
	if (searchState.includeUnknownScreen) query.include_unknown_screen = 'true';
	appendNumberParam(query, 'moisture_max', searchState.moistureMax);
	appendStringParam(query, 'score_protocol', searchState.scoreProtocol);
	appendStringArrayParam(query, 'certification', searchState.certifications);
	if (searchState.grower) {
		query.grower = searchState.grower.name;
		if (searchState.grower.exact) query.grower_match = 'exact';
		appendStringArrayParam(query, 'grower_country', searchState.grower.countries);
	}
	appendStringParam(query, 'cultivar_detail', searchState.cultivarDetail);
	appendStringParam(query, 'type', searchState.type);
	appendStringParam(query, 'grade', searchState.grade);
	appendStringParam(query, 'appearance', searchState.appearance);
	appendStringParam(query, 'name', searchState.name);
	if (Array.isArray(searchState.region)) {
		appendStringArrayParam(query, 'region', searchState.region);
	} else {
		appendStringParam(query, 'region', searchState.region);
	}
	appendNumberParam(query, 'score_value_min', searchState.scoreValueMin);
	appendNumberParam(query, 'score_value_max', searchState.scoreValueMax);
	appendNumberParam(query, 'price_per_lb_min', searchState.pricePerLbMin);
	appendNumberParam(query, 'price_per_lb_max', searchState.pricePerLbMax);
	appendNumberParam(query, 'elevation_min_masl', searchState.elevationMinMasl);
	appendNumberParam(query, 'elevation_max_masl', searchState.elevationMaxMasl);
	if (searchState.includeUnknownElevation) query.include_unknown_elevation = 'true';
	appendStringParam(query, 'arrival_date', searchState.arrivalDate);
	appendStringParam(query, 'stocked_date', searchState.stockedDate);
	appendNumberParam(query, 'stocked_days', searchState.stockedDays);

	if (options.coffeeIds && options.coffeeIds.length > 0) {
		query.ids = options.coffeeIds;
	}

	return toParchmentCatalogQuery(
		query as unknown as Record<string, CatalogQueryValue>
	) as ParchmentCatalogListQuery;
}

// openapi-fetch resolves non-2xx catalog responses as `{ error: <json body> }`
// instead of rejecting, so translate the parsed error body into a typed Error the
// caller can route. Parchment emits a structured envelope `{ error: { code, message } }`
// and maps CatalogSchemaUnavailableError to a 503 with `code: "schema_unavailable"`,
// so that body becomes a CatalogSchemaUnavailableError and the controlled fallback
// runs; everything else throws a real Error to preserve the SSR 500 path.
function normalizeCatalogListError(error: unknown): Error {
	if (error instanceof Error) {
		return error;
	}

	if (error && typeof error === 'object') {
		const body = error as { error?: unknown; message?: unknown };
		const envelope =
			body.error && typeof body.error === 'object'
				? (body.error as { code?: unknown; message?: unknown })
				: null;
		const envelopeMessage = typeof envelope?.message === 'string' ? envelope.message : undefined;
		const topLevelMessage = typeof body.message === 'string' ? body.message : undefined;
		const message = envelopeMessage ?? topLevelMessage;

		// Structured Parchment envelope: `{ error: { code: "schema_unavailable", message } }`.
		if (envelope?.code === 'schema_unavailable') {
			return new CatalogSchemaUnavailableError(message ?? 'Catalog schema unavailable');
		}

		// Legacy/flat body shape kept for backward compatibility.
		if (body.error === 'Catalog schema unavailable') {
			return new CatalogSchemaUnavailableError(message ?? 'Catalog schema unavailable');
		}

		if (message) {
			return new Error(message);
		}
	}

	return new Error(typeof error === 'string' ? error : 'Catalog request failed');
}

function extractParchmentCatalogBody(result: CatalogListResult): CatalogListBody {
	if (result.error) {
		throw normalizeCatalogListError(result.error);
	}

	if (Array.isArray(result.data)) {
		return { data: result.data, pagination: { total: result.data.length } };
	}

	return result.data ?? { data: [], pagination: { total: 0 } };
}

function extractParchmentCatalogRows(body: CatalogListBody): SdkCatalogItem[] {
	return Array.isArray(body.data) ? (body.data as SdkCatalogItem[]) : [];
}

function getParchmentCatalogTotal(body: CatalogListBody, rows: SdkCatalogItem[]): number {
	return typeof body.pagination?.total === 'number' ? body.pagination.total : rows.length;
}

function isCatalogSchemaUnavailableError(error: unknown): error is Error {
	return (
		error instanceof Error &&
		(error.name === 'CatalogSchemaUnavailableError' ||
			error.name === 'ParchmentConfigError' ||
			error.message.includes('Structured process filters are unavailable'))
	);
}

function stripProcessFacetFilters(
	state: CatalogUrlState,
	preserveDecafAlias = false
): CatalogUrlState {
	const filters = { ...state.filters };
	for (const key of PROCESS_FACET_FILTER_KEYS) {
		if (preserveDecafAlias && key === 'processing_base_method') continue;
		delete filters[key];
	}

	return {
		...state,
		filters
	};
}

function stripPremiumDiscoveryFilters(state: CatalogUrlState): CatalogUrlState {
	const filters = { ...state.filters };
	for (const key of PREMIUM_DISCOVERY_FILTER_KEYS) {
		delete filters[key];
	}

	return { ...state, filters };
}

function stripScoreRangeFilter(state: CatalogUrlState): CatalogUrlState {
	const { score_value: _scoreValue, ...filters } = state.filters;
	return { ...state, filters };
}

function stripPriceRangeFilter(state: CatalogUrlState): CatalogUrlState {
	const { cost_lb: _costLb, ...filters } = state.filters;
	return { ...state, filters };
}

function stripFlavorFilters(state: CatalogUrlState): CatalogUrlState {
	const filters = { ...state.filters };
	for (const key of FLAVOR_FILTER_KEYS) delete filters[key];
	return { ...state, filters };
}

// Parchment rejects a variety, species, drying, flavor or fermentation time code it
// does not know (400 invalid_query) instead of returning an empty result. Codes in
// the UI come from that vocabulary, so this only happens for a hand-edited or
// outdated link. The error names one parameter and the codes it rejected.
const TAXONOMY_PARAM_FILTER_KEYS: Readonly<
	Record<string, (typeof LISTED_CODE_FILTER_KEYS)[number]>
> = {
	varietyCode: 'variety_code',
	speciesCode: 'species_code',
	dryingMethodCode: 'drying_method_code',
	flavorNote: 'flavor_note',
	flavorGroup: 'flavor_group',
	fermentationTime: 'fermentation_time'
};

interface UnknownTaxonomyCodes {
	filterKey: (typeof LISTED_CODE_FILTER_KEYS)[number];
	codes: Set<string>;
}

function readUnknownTaxonomyCodes(error: unknown): UnknownTaxonomyCodes | null {
	if (!(error instanceof Error)) return null;
	const match =
		/^Unknown (varietyCode|speciesCode|dryingMethodCode|flavorNote|flavorGroup|fermentationTime) ([^:]*)/.exec(
			error.message
		);
	if (!match) return null;
	return {
		filterKey: TAXONOMY_PARAM_FILTER_KEYS[match[1]],
		codes: new Set(
			[...match[2].matchAll(/"([^"]+)"/g)].map(([, code]) => code.trim().toLowerCase())
		)
	};
}

/**
 * Drops the codes Parchment rejected and keeps every other selection in the
 * link. Parchment reads codes comma-separated and without regard to case.
 */
function stripUnknownTaxonomyCodes(
	state: CatalogUrlState,
	unknown: UnknownTaxonomyCodes
): CatalogUrlState {
	const filters = { ...state.filters };
	const requested = filters[unknown.filterKey];
	const codes = (Array.isArray(requested) ? requested : [])
		.flatMap((value) => value.split(','))
		.map((code) => code.trim())
		.filter(Boolean);
	const recognized = codes.filter((code) => !unknown.codes.has(code.toLowerCase()));
	// When no rejected code can be found in the link, drop the whole filter so
	// the next read cannot fail the same way.
	if (recognized.length > 0 && recognized.length < codes.length) {
		filters[unknown.filterKey] = recognized;
	} else {
		delete filters[unknown.filterKey];
	}
	return { ...state, filters };
}

function stripFreshnessFilters(state: CatalogUrlState): CatalogUrlState {
	const { stocked_date: _stockedDate, stocked_days: _stockedDays, ...filters } = state.filters;
	return { ...state, filters };
}

function stripAdvancedSort(state: CatalogUrlState): CatalogUrlState {
	if (!state.sortField || isPublicCatalogSortField(state.sortField)) return state;
	return { ...state, sortField: null, sortDirection: null };
}

// Schema graph is SEO metadata on the critical path; bound it to the visible page
// so the tracked-only view (up to TRACKED_VIEW_LIMIT rows) can't make it expensive.
const SCHEMA_ROW_LIMIT = 30;

type CatalogResourceItem = ReturnType<typeof toCatalogResourceItem>;

// Non-critical, public: cards render without price context and hydrate it in as
// this resolves. Degrades to an empty context panel rather than failing the page.
async function streamOriginPriceStats(
	client: ParchmentClient | null,
	visibility: { showWholesale: boolean; wholesaleOnly: boolean }
): Promise<CatalogOriginPriceStats> {
	if (!client) return [];
	try {
		const statsQuery: CatalogOriginPriceStatsQuery = {
			showWholesale: visibility.showWholesale ? 'true' : 'false'
		};
		if (visibility.wholesaleOnly) statsQuery.wholesaleOnly = 'true';

		const { data } = await client.catalog.originPriceStats(statsQuery);
		return data?.originPriceStats ?? [];
	} catch (error) {
		console.error('Error loading origin price stats from Parchment:', error);
		return [];
	}
}

// Deep-link enrichment: if the linked coffee is off the current page, fetch it out
// of band so the main rows render first and the deep-linked card hydrates after.
// A deep-link failure (including schema-unavailable) degrades to null and never
// blanks the catalog.
async function streamDeepLinkCoffee(options: {
	client: ParchmentClient | null;
	deepLinkCoffeeId: number | null;
	catalogData: SdkCatalogItem[];
	trackedOnly: boolean;
	trackedLotIds: number[];
	baseState: CatalogUrlState;
}): Promise<CatalogResourceItem | null> {
	const { client, deepLinkCoffeeId, catalogData, trackedOnly, trackedLotIds, baseState } = options;
	if (!client || deepLinkCoffeeId === null) return null;
	if (catalogData.some((coffee) => coffee.id === deepLinkCoffeeId)) return null;
	if (trackedOnly && !trackedLotIds.includes(deepLinkCoffeeId)) return null;

	try {
		const deepLinkCatalogState: CatalogUrlState = {
			...baseState,
			filters: {},
			sortField: null,
			sortDirection: null
		};
		const deepLinkResult = (await client.catalog.list(
			buildParchmentCatalogQuery(deepLinkCatalogState, {
				stocked: 'all',
				coffeeIds: [deepLinkCoffeeId],
				limit: 1,
				page: 1
			}) as CatalogListQuery
		)) as CatalogListResult;
		const deepLinkBody = extractParchmentCatalogBody(deepLinkResult);
		const deepLinkRows = extractParchmentCatalogRows(deepLinkBody);
		if (deepLinkRows.length === 0) return null;

		return toCatalogResourceItem(deepLinkRows[0] as Parameters<typeof toCatalogResourceItem>[0]);
	} catch (error) {
		console.error('Error loading deep-link coffee from Parchment:', error);
		return null;
	}
}

export const load: PageServerLoad = async (event) => {
	const { locals, url } = event;
	const requestedCatalogState = parseCatalogUrlState(url, '/catalog');
	const catalogAccess = resolveCatalogAccessCapabilities({
		principal: locals.principal
	});
	const hasDecafAlias = requestedCatalogState.filters.processing_base_method === 'Decaf';
	const preserveDecafAlias = catalogAccess.canUseDecafFilter && hasDecafAlias;
	const deniedProcessParams = catalogAccess.canUseProcessFacets
		? []
		: getRequestedProcessFacetParams(url.searchParams).filter(
				(key) => !(hasDecafAlias && key === 'processing_base_method')
			);
	const deniedPremiumDiscoveryParams = catalogAccess.canUseAdvancedFilters
		? []
		: getRequestedPremiumDiscoveryParams(url.searchParams);
	const deniedAdvancedSort =
		!catalogAccess.canUseAdvancedSorts &&
		Boolean(requestedCatalogState.sortField) &&
		!isPublicCatalogSortField(requestedCatalogState.sortField ?? '');
	const catalogAccessNotice: CatalogAccessDeniedNotice | null = createCatalogAccessDeniedNotice({
		isAuthenticated: locals.principal.isAuthenticated,
		processParams: deniedProcessParams,
		decafParams: catalogAccess.canUseDecafFilter
			? []
			: [
					...(requestedCatalogState.filters.decaf !== undefined ? ['decaf'] : []),
					...(hasDecafAlias ? ['processing_base_method'] : [])
				],
		premiumDiscoveryParams: deniedPremiumDiscoveryParams,
		advancedSortRequested: deniedAdvancedSort
	});
	const processAuthorizedCatalogState = catalogAccess.canUseProcessFacets
		? requestedCatalogState
		: stripProcessFacetFilters(requestedCatalogState, preserveDecafAlias);
	const decafAuthorizedCatalogState = catalogAccess.canUseDecafFilter
		? processAuthorizedCatalogState
		: {
				...processAuthorizedCatalogState,
				filters: Object.fromEntries(
					Object.entries(processAuthorizedCatalogState.filters).filter(([key]) => key !== 'decaf')
				)
			};
	const discoveryAuthorizedCatalogState = catalogAccess.canUseAdvancedFilters
		? decafAuthorizedCatalogState
		: stripPremiumDiscoveryFilters(decafAuthorizedCatalogState);
	const freshnessAuthorizedCatalogState = catalogAccess.canUseAdvancedFilters
		? discoveryAuthorizedCatalogState
		: stripFreshnessFilters(discoveryAuthorizedCatalogState);
	const scoreAuthorizedCatalogState = catalogAccess.canUsePriceScoreRanges
		? freshnessAuthorizedCatalogState
		: stripScoreRangeFilter(freshnessAuthorizedCatalogState);
	// Price is the one range every signed-in account may use (ADR-005).
	const rangeAuthorizedCatalogState = catalogAccess.canUsePriceRanges
		? scoreAuthorizedCatalogState
		: stripPriceRangeFilter(scoreAuthorizedCatalogState);
	const sortAuthorizedCatalogState = catalogAccess.canUseAdvancedSorts
		? rangeAuthorizedCatalogState
		: stripAdvancedSort(rangeAuthorizedCatalogState);
	// A cup score order from a link ends with its protocol when that filter was stripped.
	const authorizedCatalogState: CatalogUrlState = {
		...sortAuthorizedCatalogState,
		...catalogSortAfterFilterChange(
			sortAuthorizedCatalogState,
			requestedCatalogState.filters,
			sortAuthorizedCatalogState.filters
		)
	};
	const visibility = resolveCatalogVisibility({
		principal: locals.principal,
		showWholesaleRequested: authorizedCatalogState.showWholesale,
		wholesaleOnlyRequested: url.searchParams.get('wholesaleOnly') === 'true'
	});
	const initialCatalogState: CatalogUrlState = {
		...authorizedCatalogState,
		showWholesale: visibility.showWholesale,
		wholesaleOnly: visibility.wholesaleOnly
	};
	const deepLinkCoffeeId = parseCatalogDeepLinkCoffeeId(url.searchParams.get('coffee'));
	let catalogData: SdkCatalogItem[] = [];
	let count: number | null = 0;
	let catalogSchemaUnavailable: { message: string } | null = null;

	const userId = locals.principal.isAuthenticated ? locals.principal.userId : null;
	const isMember =
		locals.principal.primaryAppRole === 'member' || locals.principal.primaryAppRole === 'admin';
	const hasParchmentAccess =
		isMember || (locals.principal.isAuthenticated && locals.principal.ppiAccess === true);
	// Watchlist-only view: restrict results to the user's tracked lots, including
	// delisted ones, so the whole watchlist is reviewable in one place.
	const trackedOnly =
		url.searchParams.get('tracked') === 'only' && Boolean(userId && hasParchmentAccess);

	// Reused for catalog reads and authenticated portfolio enrichment. For
	// authenticated callers the catalog credential resolver selects session mode,
	// so one request-bound client can serve both contracts.
	let catalogClient: ParchmentClient | null = null;
	const getSessionParchmentClient = async (): Promise<ParchmentClient> => {
		if (catalogClient) return catalogClient;
		catalogClient = await createParchmentServerClient(event, { mode: 'session' });
		return catalogClient;
	};

	// Tracked-only rows are queried by id, so the watchlist ids are the one piece of
	// user-specific data on the critical path — and only for that view. The normal
	// public catalog never blocks on watchlist/procurement enrichment.
	let trackedLotIdsForQuery: number[] | null = [];
	if (trackedOnly && userId) {
		try {
			trackedLotIdsForQuery = await getTrackedLotIds(await getSessionParchmentClient());
		} catch (error) {
			console.error('Error loading tracked-only lot ids:', error);
			trackedLotIdsForQuery = null;
		}
	}

	// Reused for the critical catalog list plus the deferred origin-stats and
	// deep-link reads so every Parchment call presents the same principal and
	// shares one client per load.
	let effectiveCatalogState: CatalogUrlState = trackedOnly
		? {
				...initialCatalogState,
				filters: {},
				sortField: null,
				sortDirection: null,
				showWholesale: true,
				wholesaleOnly: false,
				pagination: { page: 1, limit: TRACKED_VIEW_LIMIT }
			}
		: initialCatalogState;

	let unrecognizedCodeFilters = false;
	let flavorFiltersUnavailable = false;
	try {
		if (!trackedOnly || (trackedLotIdsForQuery !== null && trackedLotIdsForQuery.length > 0)) {
			const client =
				catalogClient ??
				(await createParchmentServerClient(event, {
					mode: resolveCatalogCredentialMode(locals)
				}));
			catalogClient = client;
			const trackedQueryIds = trackedLotIdsForQuery ?? [];
			const listCatalog = async (state: CatalogUrlState) =>
				extractParchmentCatalogBody(
					(await client.catalog.list(
						buildParchmentCatalogQuery(state, {
							stocked: trackedOnly || state.includeUnstocked ? 'all' : 'true',
							projection: 'summary',
							...(trackedOnly
								? { coffeeIds: trackedQueryIds, limit: TRACKED_VIEW_LIMIT, page: 1 }
								: {})
						}) as CatalogListQuery
					)) as CatalogListResult
				);
			let catalogBody: CatalogListBody | null = null;
			// Parchment reports one taxonomy filter at a time, so a link can need
			// one more read for each of them.
			for (let retries = 0; catalogBody === null; retries += 1) {
				try {
					catalogBody = await listCatalog(effectiveCatalogState);
				} catch (error) {
					// The catalog itself is fine without its flavor notes, so show it
					// without that filter instead of an unavailable page.
					if (
						isCatalogSchemaUnavailableError(error) &&
						FLAVOR_FILTER_KEYS.some((key) => key in effectiveCatalogState.filters)
					) {
						effectiveCatalogState = stripFlavorFilters(effectiveCatalogState);
						flavorFiltersUnavailable = true;
						continue;
					}
					const unknown = readUnknownTaxonomyCodes(error);
					if (!unknown || retries >= LISTED_CODE_FILTER_KEYS.length) throw error;
					// Show the catalog without the unrecognized codes and say so,
					// instead of failing the page.
					effectiveCatalogState = stripUnknownTaxonomyCodes(effectiveCatalogState, unknown);
					unrecognizedCodeFilters = true;
				}
			}
			catalogData = extractParchmentCatalogRows(catalogBody);
			count = getParchmentCatalogTotal(catalogBody, catalogData);
		}
	} catch (error) {
		if (!isCatalogSchemaUnavailableError(error)) {
			throw error;
		}

		catalogSchemaUnavailable = { message: error.message };
	}

	const catalogResources = (catalogData ?? []).map((item) =>
		toCatalogResourceItem(item as Parameters<typeof toCatalogResourceItem>[0])
	);

	// ---------------------------------------------------------------------------
	// Deferred / streamed enrichment. Each value below is an un-awaited promise so
	// the page renders the critical grid immediately (SvelteKit streams the value
	// in when it resolves). Every one degrades to a safe empty default on failure,
	// so slow or failing enrichment can never blank the catalog.
	// ---------------------------------------------------------------------------

	// Deep-link card: hydrated after the first rows instead of blocking the response.
	const deepLinkCoffee = streamDeepLinkCoffee({
		client: catalogClient,
		deepLinkCoffeeId,
		catalogData,
		trackedOnly,
		trackedLotIds: trackedLotIdsForQuery ?? [],
		baseState: effectiveCatalogState
	});

	// Origin price context: public, non-critical.
	const originPriceStats = streamOriginPriceStats(catalogClient, effectiveCatalogState);

	// Member-only enrichment. Anonymous loads resolve to [] with no server work, so
	// user-specific watchlist/procurement data never enters the public render and is
	// never part of a public cacheable output. If the watchlist read fails, keep the
	// client in an unknown state so toggle controls stay disabled rather than
	// misrepresenting tracked lots as untracked.
	const trackedLotIds: Promise<number[] | null> = trackedOnly
		? Promise.resolve(trackedLotIdsForQuery)
		: userId && hasParchmentAccess
			? getSessionParchmentClient()
					.then((client) => getTrackedLotIds(client))
					.catch((error) => {
						console.error('Error loading tracked lot ids:', error);
						return null;
					})
			: Promise.resolve([]);

	const briefMatchSummaries: Promise<SourcingBriefMatchSummary[]> =
		userId && hasParchmentAccess
			? getSessionParchmentClient()
					.then((client) => getActiveSourcingBriefMatches(client, 10))
					.catch((error) => {
						console.error('Error loading brief match summaries:', error);
						return [];
					})
			: Promise.resolve([]);

	const baseUrl = `${url.protocol}//${url.host}`;
	const schemaService = createSchemaService(baseUrl);
	const schemaData = schemaService.generateSchemaGraph([
		schemaService.generateOrganizationSchema(),
		schemaService.generateCoffeeCollectionSchema(
			catalogResources.slice(0, SCHEMA_ROW_LIMIT) as Record<string, unknown>[],
			`${baseUrl}/catalog`
		)
	]);

	return {
		data: catalogResources,
		trainingData: catalogResources,
		initialCatalogState: effectiveCatalogState,
		originPriceStats,
		trackedLotIds,
		trackedOnly,
		briefMatchSummaries,
		deepLinkCoffee,
		catalogAccess,
		catalogAccessNotice,
		unrecognizedCodeFilters,
		flavorFiltersUnavailable,
		catalogSchemaUnavailable,
		pagination: buildPagination(effectiveCatalogState, count ?? catalogResources.length),
		meta: buildPublicMeta({
			baseUrl,
			path: '/catalog',
			title: 'Green Coffee Catalog — 1,200+ Specialty Coffees | Purveyors',
			description:
				'Browse 1,200+ specialty and commercial green coffees from 40+ US importers and roasters. Filter by origin, processing method, altitude, and price. Updated daily with real-time inventory.',
			keywords: [
				'green coffee',
				'specialty coffee catalog',
				'green coffee prices',
				'Ethiopian green coffee',
				'Colombian green coffee',
				'washed natural honey processing',
				'coffee importers',
				'green coffee suppliers',
				'buy green coffee',
				'coffee roasters'
			],
			ogTitle: 'Green Coffee Catalog — 1,200+ Specialty Coffees | Purveyors',
			ogDescription:
				'Browse 1,200+ specialty green coffees from 40+ US suppliers. Filter by Ethiopian, Colombian, and Guatemalan origins; washed, natural, and honey processing; plus real-time pricing and daily inventory updates.',
			twitterTitle: 'Green Coffee Catalog | Purveyors',
			twitterDescription:
				'1,200+ specialty green coffees from 40+ US importers. Origin, processing, altitude, and daily pricing.',
			image: resolvePublicPageSocialImage({
				baseUrl,
				preferredPath: '/og/catalog.jpg',
				alt: 'Purveyors catalog social preview card'
			}),
			schemaData
		})
	};
};
