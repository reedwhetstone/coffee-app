import { writable, derived, get } from 'svelte/store';
import {
	buildCatalogRequestParams,
	buildCatalogShareParams,
	createDefaultCatalogUrlState,
	type CatalogFilterValue,
	type CatalogUrlState
} from '$lib/catalog/urlState';
import { preserveCatalogExperienceParams } from '$lib/catalog/mapState';
import { catalogSortAfterFilterChange } from '$lib/catalog/filterModel';
import type { FlavorFacetGroup } from '$lib/catalog/flavorNotes';
import type {
	CatalogFacetCount,
	CatalogFilterOptions,
	CatalogFilterVocabulary,
	CatalogGradeEntry
} from '$lib/catalog/filterOptions';
import {
	isCatalogRoute,
	getDefaultSortSettings,
	getFilterableColumns,
	sanitizeFilters,
	getFieldValue,
	processData,
	arraysEqual,
	type DataItem
} from '$lib/data/catalogFilters';

// Define types
type FilterValue = CatalogFilterValue;

// Field names Parchment may use on a stripped-filter notice to name the
// filter param it dropped. coffee-app stays a shell: it does not decide which
// filters are entitled, it only believes the server about what was stripped so
// the UI can reconcile local active-filter state to the server-applied result.
const STRIPPED_FILTER_NOTICE_FIELDS = [
	'deniedParams',
	'strippedParams',
	'params',
	'param',
	'fields',
	'field',
	'filters',
	'filter'
] as const;

const UPSTREAM_NOTICE_TO_APP_FILTER_KEY: Readonly<Record<string, string>> = {
	scoreValueMin: 'score_value',
	scoreValueMax: 'score_value',
	pricePerLbMin: 'cost_lb',
	pricePerLbMax: 'cost_lb',
	elevationMinMasl: 'elevation_masl',
	elevationMaxMasl: 'elevation_masl',
	includeUnknownElevation: 'elevation_masl',
	stockedDate: 'stocked_date',
	stockedDays: 'stocked_days',
	arrivalDate: 'arrival_date',
	variety: 'cultivar_detail',
	varietyCode: 'variety_code',
	speciesCode: 'species_code',
	dryingMethodCode: 'drying_method_code',
	fermentationTime: 'fermentation_time',
	flavorNote: 'flavor_note',
	flavorGroup: 'flavor_group',
	gradeCode: 'grade_code',
	labAnalyzed: 'lab_analyzed',
	screenMin: 'screen_size',
	screenMax: 'screen_size',
	includeUnknownScreen: 'screen_size',
	moistureMax: 'moisture_max',
	scoreProtocol: 'score_protocol',
	growerMatch: 'grower',
	growerCountry: 'grower'
};

/**
 * Extracts the set of filter param keys that upstream reports as stripped from a
 * lenient website request. Only returns keys the server explicitly names, so a
 * filter is never cleared unless the API says it was dropped.
 */
function extractStrippedFilterKeys(notices: unknown[]): string[] {
	const keys = new Set<string>();
	for (const notice of notices) {
		if (!notice || typeof notice !== 'object') continue;
		const record = notice as Record<string, unknown>;
		for (const field of STRIPPED_FILTER_NOTICE_FIELDS) {
			const value = record[field];
			if (Array.isArray(value)) {
				for (const candidate of value) {
					if (typeof candidate === 'string' && candidate.trim() !== '') {
						keys.add(candidate.trim());
					}
				}
			} else if (typeof value === 'string' && value.trim() !== '') {
				keys.add(value.trim());
			}
		}
	}
	return Array.from(keys, (key) => UPSTREAM_NOTICE_TO_APP_FILTER_KEY[key] ?? key);
}

type CatalogPaginationState = {
	page: number;
	limit: number;
	total: number;
	totalPages: number;
	hasNext: boolean;
	hasPrev: boolean;
};

type FilterState = {
	portfolioServerSide: boolean;
	routeId: string;
	sortField: string | null;
	sortDirection: 'asc' | 'desc' | null;
	showWholesale: boolean;
	wholesaleOnly: boolean;
	/** Catalog only: also list coffees that are no longer in stock. */
	includeUnstocked: boolean;
	filters: Record<string, FilterValue>;
	uniqueValues: Record<string, unknown[]>;
	/** Catalog only: how many coffees each option matches under the other active filters. */
	facetCounts: Record<string, CatalogFacetCount[]>;
	/** Catalog only: variety, species and drying labels, for callers who may filter on them. */
	vocabulary: CatalogFilterVocabulary | null;
	/** Catalog only: grade designations, for callers who may filter on them. */
	grades: CatalogGradeEntry[] | null;
	/** Catalog only: flavor groups, notes and counts, for callers who may filter on them. */
	flavorGroups: FlavorFacetGroup[] | null;
	/** Catalog only: coffees with no standardized variety under the other active filters. */
	unstandardizedVarietyCount: number | null;
	/** Catalog only: whether the option lists are being read, are current, or could not be read. */
	optionsStatus: 'loading' | 'ready' | 'unavailable';
	originalData: DataItem[]; // Keep for backward compatibility
	filteredData: DataItem[];
	serverData: DataItem[]; // Server-side filtered/sorted data
	pagination: CatalogPaginationState;
	lastProcessedString: string;
	processing: boolean;
	isLoading: boolean; // First-mount pending state for server requests (drives full skeleton)
	isRefetching: boolean; // Refetch pending state while stale rows stay visible (drives overlay)
	hasLoadedOnce: boolean; // True once server rows have been provided or fetched at least once
	/**
	 * Catalog only: whether the rows and total answer the filters, sort and page
	 * now selected. `pending` from the moment a read for them is scheduled until
	 * it answers; `failed` when it could not be read, so the rows on screen are
	 * still from an earlier query.
	 */
	resultsStatus: 'current' | 'pending' | 'failed';
	catalogResponseMeta: Record<string, unknown> | null;
	catalogNotices: unknown[];
	initialized: boolean;
	initializingRoute: string | null;
	lastDebounceId: NodeJS.Timeout | null;
	lastProcessedCacheKey: string | null;
	changeCounter: number;
};

type InitializeRouteOptions = {
	portfolioServerSide?: boolean;
	catalogUrlState?: CatalogUrlState;
	pagination?: CatalogPaginationState;
	serverData?: DataItem[];
};

function createInitialCatalogPagination(): CatalogPaginationState {
	const defaultCatalogState = createDefaultCatalogUrlState();
	return {
		page: defaultCatalogState.pagination.page,
		limit: defaultCatalogState.pagination.limit,
		total: 0,
		totalPages: 0,
		hasNext: false,
		hasPrev: false
	};
}

// Initialize default state
const initialState: FilterState = {
	portfolioServerSide: false,
	routeId: '',
	sortField: null,
	sortDirection: null,
	showWholesale: true,
	wholesaleOnly: false,
	includeUnstocked: false,
	filters: {},
	uniqueValues: {},
	facetCounts: {},
	vocabulary: null,
	grades: null,
	flavorGroups: null,
	unstandardizedVarietyCount: null,
	optionsStatus: 'loading',
	originalData: [],
	filteredData: [],
	serverData: [],
	pagination: createInitialCatalogPagination(),
	lastProcessedString: '',
	processing: false,
	isLoading: false,
	isRefetching: false,
	hasLoadedOnce: false,
	resultsStatus: 'current',
	catalogResponseMeta: null,
	catalogNotices: [],
	initialized: false,
	initializingRoute: null,
	lastDebounceId: null,
	lastProcessedCacheKey: null,
	changeCounter: 0
};

/**
 * Replaces the filters. Every filter change goes through here, so a sort that
 * depends on a filter ends with it whichever control made the change.
 */
function applyFilters(state: FilterState, filters: Record<string, FilterValue>): void {
	Object.assign(state, catalogSortAfterFilterChange(state, state.filters, filters));
	state.filters = filters;
}

// Create the store
function createFilterStore() {
	const { subscribe, update } = writable<FilterState>(initialState);

	function toCatalogUrlState(state: FilterState): CatalogUrlState {
		const defaultCatalogState = createDefaultCatalogUrlState();
		return {
			...defaultCatalogState,
			filters: state.filters,
			sortField: state.sortField,
			sortDirection: state.sortDirection,
			showWholesale: state.showWholesale,
			wholesaleOnly: state.wholesaleOnly,
			...(state.includeUnstocked ? { includeUnstocked: true } : {}),
			pagination: {
				page: state.pagination.page,
				limit: state.pagination.limit
			}
		};
	}

	function buildQueryParams(state: FilterState): URLSearchParams {
		return buildCatalogRequestParams(toCatalogUrlState(state), state.routeId);
	}

	function buildShareQueryParams(state: FilterState): URLSearchParams {
		return buildCatalogShareParams(toCatalogUrlState(state), state.routeId);
	}

	function syncCatalogUrl(state: FilterState) {
		if (typeof window === 'undefined' || !isCatalogRoute(state.routeId)) {
			return;
		}

		const params = preserveCatalogExperienceParams(
			new URLSearchParams(window.location.search),
			buildShareQueryParams(state)
		);
		const search = params.toString();
		const nextUrl = `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`;
		const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;

		if (nextUrl !== currentUrl) {
			window.history.replaceState(window.history.state, '', nextUrl);
		}
	}

	// Server fetch debouncing plus request-lifecycle guards. The abort controller
	// cancels an in-flight request when a newer fetch starts; the monotonic
	// sequence id ensures a slower earlier response can never overwrite newer
	// filter state even if the transport (or a test mock) ignores the abort.
	let serverFetchTimeout: NodeJS.Timeout | null = null;
	let activeAbortController: AbortController | null = null;
	let requestSequence = 0;

	/**
	 * Fetches data from the server with current filter/sort/pagination settings.
	 * Includes debouncing, request cancellation, and a sequence guard so
	 * stale-while-revalidate interactions stay correct under rapid changes.
	 */
	async function fetchServerData() {
		const state = get({ subscribe });

		// Only fetch for catalog route
		if (!isCatalogRoute(state.routeId)) {
			return;
		}

		// Clear existing timeout
		if (serverFetchTimeout) {
			clearTimeout(serverFetchTimeout);
		}

		// Invalidate any request still in flight the moment a newer fetch is
		// scheduled, not when the debounce fires. Bumping the sequence and
		// aborting the active controller here closes the window where an earlier
		// response could resolve during the 150ms debounce and still match
		// requestSequence, landing stale rows/pagination and stripped-filter
		// reconciliation against the newer filter state.
		activeAbortController?.abort();
		activeAbortController = null;
		const requestId = ++requestSequence;

		// The rows on screen stop answering the selection now, not 150ms from
		// now: anything that reads them as the result for these filters (an empty
		// result, most of all) has to wait for this request.
		update((s) => ({ ...s, resultsStatus: 'pending' }));

		// Debounce server requests for better performance
		serverFetchTimeout = setTimeout(async () => {
			const controller = new AbortController();
			activeAbortController = controller;

			// First mount shows the full skeleton; subsequent fetches keep the
			// already-visible rows and surface a quiet refetch state instead.
			update((s) => ({
				...s,
				isLoading: !s.hasLoadedOnce,
				isRefetching: s.hasLoadedOnce
			}));

			try {
				const currentState = get({ subscribe });
				const params = buildQueryParams(currentState);
				params.set('projection', 'summary');
				const queryString = params.toString();
				const response = await fetch(`/api/catalog${queryString ? `?${queryString}` : ''}`, {
					signal: controller.signal
				});

				if (!response.ok) {
					throw new Error(`HTTP ${response.status}: ${response.statusText}`);
				}

				const result = await response.json();

				// A newer request superseded this one while it was in flight; drop
				// this response so it cannot overwrite fresher state.
				if (requestId !== requestSequence) {
					return;
				}

				const meta =
					result?.meta && typeof result.meta === 'object'
						? (result.meta as Record<string, unknown>)
						: null;
				const notices = Array.isArray(meta?.notices) ? meta.notices : [];
				const strippedKeys = extractStrippedFilterKeys(notices);
				const sortWasStripped = strippedKeys.includes('sort');

				if (activeAbortController === controller) {
					activeAbortController = null;
				}

				update((s) => {
					// Reconcile local active-filter state to the server-applied result:
					// drop any filter the API reported as stripped so the UI never
					// claims an unentitled filter is still active.
					const filters =
						strippedKeys.length > 0
							? (Object.fromEntries(
									Object.entries(s.filters).filter(([key]) => !strippedKeys.includes(key))
								) as Record<string, FilterValue>)
							: s.filters;

					const sort = sortWasStripped
						? { sortField: null, sortDirection: null }
						: catalogSortAfterFilterChange(s, s.filters, filters);

					return {
						...s,
						filters,
						...sort,
						serverData: result.data || [],
						pagination: result.pagination || s.pagination,
						filteredData: result.data || [], // Keep filteredData in sync for backward compatibility
						catalogResponseMeta: meta,
						catalogNotices: notices,
						isLoading: false,
						isRefetching: false,
						hasLoadedOnce: true,
						resultsStatus: 'current',
						changeCounter: s.changeCounter + 1
					};
				});

				// Keep the shareable URL and the option counts honest about the
				// effective filter state.
				if (strippedKeys.length > 0) {
					syncCatalogUrl(get({ subscribe }));
					fetchUniqueValues();
				}
			} catch (error) {
				// An aborted request is expected when a newer fetch supersedes it;
				// the newer request owns the pending state, so leave it untouched.
				if (error instanceof DOMException && error.name === 'AbortError') {
					return;
				}

				// Ignore late failures from a superseded request.
				if (requestId !== requestSequence) {
					return;
				}

				if (activeAbortController === controller) {
					activeAbortController = null;
				}

				console.error('Error fetching server data:', error);
				// Preserve the currently visible rows on error (stale-while-revalidate)
				// and only clear the pending flags.
				update((s) => ({
					...s,
					isLoading: false,
					isRefetching: false,
					resultsStatus: 'failed'
				}));
			}
		}, 150); // Debounce server requests by 150ms
	}

	// Option lists and counts follow the active filters, so they are refetched
	// with them: debounced like the rows, and guarded so a slower earlier
	// response cannot replace a newer one.
	let optionsRequestSequence = 0;
	let optionsFetchTimeout: NodeJS.Timeout | null = null;

	function fetchUniqueValues() {
		if (optionsFetchTimeout) clearTimeout(optionsFetchTimeout);
		const requestId = ++optionsRequestSequence;
		update((s) => (s.optionsStatus === 'loading' ? s : { ...s, optionsStatus: 'loading' }));
		optionsFetchTimeout = setTimeout(() => {
			optionsFetchTimeout = null;
			void loadFilterOptions(requestId);
		}, 150);
	}

	/**
	 * Fetches the catalog filter options: the values each control offers, how
	 * many coffees each one matches under the other active filters and, for
	 * callers who may use them, the variety, species and drying vocabulary.
	 */
	async function loadFilterOptions(requestId: number) {
		try {
			const params = buildQueryParams(get({ subscribe }));
			for (const key of ['page', 'limit', 'sortField', 'sortDirection', 'projection']) {
				params.delete(key);
			}
			params.set('counts', '1');

			const response = await fetch(`/api/catalog/filters?${params.toString()}`);

			if (!response.ok) {
				throw new Error(`HTTP ${response.status}: ${response.statusText}`);
			}

			const options = (await response.json()) as Partial<CatalogFilterOptions>;
			if (requestId !== optionsRequestSequence) return;

			update((s) => ({
				...s,
				uniqueValues: options.values ?? {},
				facetCounts: options.facets ?? {},
				vocabulary: options.vocabulary ?? null,
				grades: options.grades ?? null,
				flavorGroups: options.flavorGroups ?? null,
				unstandardizedVarietyCount: options.unstandardizedVarietyCount ?? null,
				optionsStatus: 'ready'
			}));
		} catch (error) {
			console.error('Error fetching unique values:', error);
			// Keep the last options on screen; only the status changes.
			if (requestId === optionsRequestSequence) {
				update((s) => ({ ...s, optionsStatus: 'unavailable' }));
			}
		}
	}

	/**
	 * Initializes the filter store for a specific route with data
	 * For catalog route, switches to server-side mode
	 * @param routeId - The route identifier (e.g., '/beans', '/roast', '/')
	 * @param data - Array of data items to initialize with
	 */
	function initializeForRoute(
		routeId: string,
		data: DataItem[],
		options: InitializeRouteOptions = {}
	) {
		// Skip if already initializing this route
		const currentState = get({ subscribe });
		if (currentState.initializingRoute === routeId) {
			return;
		}

		const isServerSideRoute = isCatalogRoute(routeId);
		const catalogUrlState = options.catalogUrlState ?? createDefaultCatalogUrlState();

		// Immediate setup with minimal processing
		update((state) => {
			state.initializingRoute = routeId;
			state.routeId = routeId;
			state.portfolioServerSide = options.portfolioServerSide === true;
			state.originalData = data;
			state.processing = false;
			state.lastProcessedCacheKey = null;

			// Set default sort settings for this route
			const { field, direction } = getDefaultSortSettings(routeId);
			state.filters = isServerSideRoute ? { ...catalogUrlState.filters } : {};
			state.showWholesale = isServerSideRoute ? catalogUrlState.showWholesale : false;
			state.wholesaleOnly = isServerSideRoute ? catalogUrlState.wholesaleOnly : false;
			state.includeUnstocked = isServerSideRoute && catalogUrlState.includeUnstocked === true;
			state.sortField = isServerSideRoute ? catalogUrlState.sortField : field;
			state.sortDirection = isServerSideRoute ? catalogUrlState.sortDirection : direction;

			// Auto-filter beans by green_coffee_inv.stocked = 'TRUE' for beans route (user can change this)
			if (routeId.includes('beans')) {
				state.filters.stocked = 'TRUE';
			}

			state.isLoading = false;
			state.isRefetching = false;

			if (isServerSideRoute) {
				state.serverData = options.serverData ?? data;
				state.pagination = options.pagination ?? {
					...createInitialCatalogPagination(),
					page: catalogUrlState.pagination.page,
					limit: catalogUrlState.pagination.limit
				};
				state.filteredData = options.serverData ?? data;
				state.catalogResponseMeta = null;
				state.catalogNotices = [];
				// Server rows provided at init (SSR hydration) count as a first load,
				// so later interactions revalidate in place instead of re-skeletoning.
				state.hasLoadedOnce = options.serverData !== undefined || data.length > 0;
				// Without rows from the server, the read scheduled below supplies them.
				state.resultsStatus = state.hasLoadedOnce ? 'current' : 'pending';
			} else {
				// For other routes, use client-side processing
				state.serverData = [];
				state.pagination = createInitialCatalogPagination();
				state.filteredData = processData(
					data,
					state.sortField,
					state.sortDirection,
					state.filters,
					state.showWholesale
				);
				state.catalogResponseMeta = null;
				state.catalogNotices = [];
				state.hasLoadedOnce = false;
				state.resultsStatus = 'current';
			}

			state.initialized = true;
			state.initializingRoute = null;

			return state;
		});

		if (isServerSideRoute) {
			setTimeout(() => {
				syncCatalogUrl(get({ subscribe }));
				fetchUniqueValues();
				if (!options.serverData && data.length === 0) {
					fetchServerData();
				}
			}, 0);
		} else {
			// For other routes, use client-side processing
			setTimeout(() => {
				updateUniqueFilterValues();
			}, 0);
		}
	}

	// Set the default sort for a route
	function setDefaultSort(routeId: string) {
		const { field, direction } = getDefaultSortSettings(routeId);
		update((state) => {
			state.sortField = field;
			state.sortDirection = direction;
			return state;
		});
		processAndUpdateFilteredData();
	}

	/**
	 * Sets the sort field for the current route
	 * @param field - The field name to sort by, or null to clear sorting
	 */
	function setSortField(field: string | null) {
		// Convert empty string to null for consistency with internal state
		const normalizedField = field === '' ? null : field;

		update((state) => {
			state.sortField = normalizedField;
			// Reset sort direction if field is cleared to maintain consistent state
			if (!normalizedField) {
				state.sortDirection = null;
			}
			// Reset to first page for server-side routes
			if (isCatalogRoute(state.routeId)) {
				state.pagination.page = 1;
			}
			return state;
		});

		const currentState = get({ subscribe });
		if (isCatalogRoute(currentState.routeId)) {
			syncCatalogUrl(currentState);
			fetchServerData();
		} else {
			processAndUpdateFilteredData();
		}
	}

	/**
	 * Sets the sort direction for the current route
	 * @param direction - 'asc', 'desc', or null to clear direction
	 */
	function setSortDirection(direction: 'asc' | 'desc' | null | string) {
		// Convert empty string to null for consistency with internal state
		const normalizedDirection =
			direction === '' || direction === null ? null : (direction as 'asc' | 'desc');

		update((state) => {
			state.sortDirection = normalizedDirection;
			// Reset to first page for server-side routes
			if (isCatalogRoute(state.routeId)) {
				state.pagination.page = 1;
			}
			return state;
		});

		const currentState = get({ subscribe });
		if (isCatalogRoute(currentState.routeId)) {
			syncCatalogUrl(currentState);
			fetchServerData();
		} else {
			processAndUpdateFilteredData();
		}
	}

	/**
	 * Sets a filter value for a specific field
	 * @param key - The field name to filter on
	 * @param value - The filter value (can be string, array, object with min/max, etc.)
	 */
	function setFilter(key: string, value: FilterValue) {
		update((state) => {
			applyFilters(state, sanitizeFilters({ ...state.filters, [key]: value }));
			// Reset to first page for server-side routes
			if (isCatalogRoute(state.routeId)) {
				state.pagination.page = 1;
			}
			return state;
		});

		const currentState = get({ subscribe });
		if (isCatalogRoute(currentState.routeId)) {
			syncCatalogUrl(currentState);
			fetchServerData();
			fetchUniqueValues();
		} else {
			processAndUpdateFilteredData();
		}
	}

	/**
	 * Sets several filters in one catalog request, for controls that change more
	 * than one at a time. An empty value clears that filter.
	 */
	function setFilters(changes: Record<string, FilterValue>) {
		update((state) => {
			applyFilters(state, sanitizeFilters({ ...state.filters, ...changes }));
			if (isCatalogRoute(state.routeId)) {
				state.pagination.page = 1;
			}
			return state;
		});

		const currentState = get({ subscribe });
		if (isCatalogRoute(currentState.routeId)) {
			syncCatalogUrl(currentState);
			fetchServerData();
			fetchUniqueValues();
		} else {
			processAndUpdateFilteredData();
		}
	}

	/**
	 * Clears a set of filters in one catalog request.
	 */
	function clearFiltersByKeys(keys: string[]) {
		const keySet = new Set(keys);
		update((state) => {
			applyFilters(
				state,
				Object.fromEntries(
					Object.entries(state.filters).filter(([key]) => !keySet.has(key))
				) as Record<string, FilterValue>
			);
			if (isCatalogRoute(state.routeId)) {
				state.pagination.page = 1;
			}
			return state;
		});

		const currentState = get({ subscribe });
		if (isCatalogRoute(currentState.routeId)) {
			syncCatalogUrl(currentState);
			fetchServerData();
			fetchUniqueValues();
		} else {
			processAndUpdateFilteredData();
		}
	}

	/**
	 * Toggles wholesale visibility on catalog routes.
	 * true (default): show retail + wholesale
	 * false: hobbyist suppliers only
	 */
	function setShowWholesale(showWholesale: boolean) {
		update((state) => {
			state.showWholesale = showWholesale;
			if (!showWholesale) {
				state.wholesaleOnly = false;
			}
			if (isCatalogRoute(state.routeId)) {
				state.pagination.page = 1;
			}
			return state;
		});

		const currentState = get({ subscribe });
		if (isCatalogRoute(currentState.routeId)) {
			syncCatalogUrl(currentState);
			fetchServerData();
			fetchUniqueValues();
		} else {
			processAndUpdateFilteredData();
		}
	}

	/**
	 * Which suppliers the catalog lists (ADR-014): every publishable coffee,
	 * hobbyist-friendly suppliers only, or wholesale suppliers only. Parchment
	 * decides who may use the wholesale-only scope.
	 */
	function setSupplierScope(scope: 'all' | 'hobbyist' | 'wholesale') {
		update((state) => {
			state.showWholesale = scope !== 'hobbyist';
			state.wholesaleOnly = scope === 'wholesale';
			if (isCatalogRoute(state.routeId)) {
				state.pagination.page = 1;
			}
			return state;
		});

		const currentState = get({ subscribe });
		if (isCatalogRoute(currentState.routeId)) {
			syncCatalogUrl(currentState);
			fetchServerData();
			fetchUniqueValues();
		}
	}

	/** Catalog only: list coffees that are no longer in stock too. */
	function setIncludeUnstocked(includeUnstocked: boolean) {
		update((state) => {
			state.includeUnstocked = includeUnstocked;
			state.pagination.page = 1;
			return state;
		});

		const currentState = get({ subscribe });
		if (isCatalogRoute(currentState.routeId)) {
			syncCatalogUrl(currentState);
			fetchServerData();
			fetchUniqueValues();
		}
	}

	/** Sets the sort field and direction in one catalog request. */
	function setSort(field: string | null, direction: 'asc' | 'desc' | null) {
		update((state) => {
			state.sortField = field;
			state.sortDirection = field ? direction : null;
			if (isCatalogRoute(state.routeId)) {
				state.pagination.page = 1;
			}
			return state;
		});

		const currentState = get({ subscribe });
		if (isCatalogRoute(currentState.routeId)) {
			syncCatalogUrl(currentState);
			fetchServerData();
		} else {
			processAndUpdateFilteredData();
		}
	}

	// Toggle sort field or direction
	function toggleSort(field: string) {
		update((state) => {
			// If the field is the same, toggle direction
			if (state.sortField === field) {
				// None -> Asc -> Desc -> None
				if (state.sortDirection === null) {
					state.sortDirection = 'asc';
				} else if (state.sortDirection === 'asc') {
					state.sortDirection = 'desc';
				} else {
					state.sortField = null;
					state.sortDirection = null;
				}
			} else {
				// If the field is different, set sort field and direction to asc
				state.sortField = field;
				state.sortDirection = 'asc';
			}
			if (isCatalogRoute(state.routeId)) {
				state.pagination.page = 1;
			}
			return state;
		});
		const currentState = get({ subscribe });
		if (isCatalogRoute(currentState.routeId)) {
			syncCatalogUrl(currentState);
			fetchServerData();
		} else {
			processAndUpdateFilteredData();
		}
	}

	// Clear active filters while preserving the current sort contract.
	function clearFilters() {
		update((state) => {
			applyFilters(state, {});
			state.showWholesale = true;
			state.wholesaleOnly = false;
			state.includeUnstocked = false;
			// Reset to first page for server-side routes
			if (isCatalogRoute(state.routeId)) {
				state.pagination.page = 1;
			}
			return state;
		});

		const currentState = get({ subscribe });
		if (isCatalogRoute(currentState.routeId)) {
			syncCatalogUrl(currentState);
			fetchServerData();
			fetchUniqueValues();
		} else {
			processAndUpdateFilteredData();
		}
	}

	/**
	 * Loads a specific page (server-side only)
	 * @param page - Page number to load
	 */
	function loadPage(page: number) {
		update((state) => {
			state.pagination.page = page;
			return state;
		});
		const currentState = get({ subscribe });
		syncCatalogUrl(currentState);
		fetchServerData();
	}

	/**
	 * Loads the next page (server-side only)
	 */
	function loadNextPage() {
		const currentState = get({ subscribe });
		if (currentState.pagination.hasNext) {
			loadPage(currentState.pagination.page + 1);
		}
	}

	/**
	 * Loads the previous page (server-side only)
	 */
	function loadPrevPage() {
		const currentState = get({ subscribe });
		if (currentState.pagination.hasPrev) {
			loadPage(currentState.pagination.page - 1);
		}
	}

	// Update unique filter values based on original data (optimized)
	function updateUniqueFilterValues() {
		try {
			update((state) => {
				if (state.portfolioServerSide) return state;
				// If already processing, don't start another update
				if (state.processing) {
					return state;
				}

				state.processing = true;

				// Don't process if there's no data
				if (!state.originalData?.length) {
					state.processing = false;
					return state;
				}

				// Optimized cache key - use data length and checksum for better performance
				const cacheKey = `${state.originalData.length}-${state.originalData[0]?.id || 'start'}-${state.originalData[state.originalData.length - 1]?.id || 'end'}`;
				if (cacheKey === state.lastProcessedCacheKey) {
					state.processing = false;
					return state;
				}

				// Save the cache key to avoid reprocessing
				state.lastProcessedCacheKey = cacheKey;

				// Optimized unique values processing with efficient Set operations
				const uniqueValues: Record<string, unknown[]> = {};
				const data = state.originalData;

				// Helper to extract and dedupe values efficiently
				const extractUnique = (fieldExtractor: (item: DataItem) => unknown) => {
					const values = new Set<string>();
					for (const item of data) {
						const value = fieldExtractor(item);
						if (value) values.add(String(value));
					}
					return values.size > 0 ? Array.from(values).sort() : null;
				};

				// Process each field type efficiently
				const sourceExtractor = (item: DataItem) => {
					const catalog = item.coffee_catalog as DataItem | undefined;
					return catalog?.source || item.source || item.vendor;
				};
				const sources = extractUnique(sourceExtractor);
				if (sources) uniqueValues.sources = sources;

				const continents = extractUnique((item) => getFieldValue(item, 'continent'));
				if (continents) uniqueValues.continents = continents;

				const countries = extractUnique((item) => getFieldValue(item, 'country'));
				if (countries) uniqueValues.countries = countries;

				const arrivalDates = extractUnique((item) => getFieldValue(item, 'arrival_date'));
				if (arrivalDates) uniqueValues.arrivalDates = arrivalDates;

				const purchaseDates = extractUnique((item) => item.purchase_date);
				if (purchaseDates) uniqueValues.purchaseDates = purchaseDates;

				const roastDates = extractUnique((item) => item.roast_date);
				if (roastDates) uniqueValues.roastDates = roastDates;

				const batchNames = extractUnique((item) => item.batch_name);
				if (batchNames) uniqueValues.batchNames = batchNames;

				// Roast IDs need special numeric sorting
				const roastIdSet = new Set<number>();
				for (const item of data) {
					if (item.roast_id) roastIdSet.add(Number(item.roast_id));
				}
				if (roastIdSet.size > 0) {
					uniqueValues.roastIds = Array.from(roastIdSet).sort((a, b) => a - b);
				}

				// Only update if there are actual changes (shallow comparison)
				const hasChanges =
					Object.keys(uniqueValues).length !== Object.keys(state.uniqueValues).length ||
					Object.keys(uniqueValues).some(
						(key) => uniqueValues[key].length !== state.uniqueValues[key]?.length
					);

				if (hasChanges) {
					state.uniqueValues = uniqueValues;
				}

				state.processing = false;
				return state;
			});
		} catch (error) {
			console.error('Error updating unique filter values:', error);
			update((state) => {
				state.processing = false;
				return state;
			});
		}
	}

	// Process and update filtered data, with optimized debounce
	function processAndUpdateFilteredData() {
		if (get({ subscribe }).portfolioServerSide) return;
		// If a debounce timer exists, clear it
		const currentState = get({ subscribe });
		if (currentState.lastDebounceId) {
			clearTimeout(currentState.lastDebounceId);
		}

		// Optimized debounce - faster response for better UX
		const debounceId = setTimeout(() => {
			update((state) => {
				// Skip if already processing to prevent race conditions
				if (state.processing) {
					return state;
				}

				state.processing = true;

				try {
					// Early return for empty data
					if (!state.originalData?.length) {
						const hadData = state.filteredData.length > 0;
						state.filteredData = [];
						state.processing = false;
						if (hadData) state.changeCounter++;
						return state;
					}

					// Optimized processing - avoid unnecessary work
					const cacheKey = `${state.sortField}-${state.sortDirection}-${state.showWholesale}-${state.wholesaleOnly}-${JSON.stringify(state.filters)}`;
					if (cacheKey === state.lastProcessedString && state.filteredData.length > 0) {
						state.processing = false;
						return state;
					}

					// Process the data efficiently
					const processedData = processData(
						state.originalData,
						state.sortField,
						state.sortDirection,
						state.filters,
						state.showWholesale
					);

					// Efficient change detection using IDs
					const dataChanged = !arraysEqual(
						state.filteredData.map((item) => item.id),
						processedData.map((item) => item.id)
					);

					state.filteredData = processedData;
					state.lastProcessedString = cacheKey;

					if (dataChanged) {
						state.changeCounter++;
					}
				} catch (err) {
					console.error('Error processing data:', err);
				} finally {
					state.processing = false;
					state.lastDebounceId = null;
				}

				return state;
			});
		}, 8); // Reduced debounce for snappier response

		// Store the debounce timer ID
		update((state) => {
			state.lastDebounceId = debounceId;
			return state;
		});
	}

	// Create a filtered data derived store
	const filteredData = derived({ subscribe }, ($state) => $state.filteredData);

	function setPortfolioPage(data: DataItem[], uniqueValues: Record<string, string[]>) {
		update((state) =>
			state.routeId !== '/beans'
				? state
				: {
						...state,
						portfolioServerSide: true,
						originalData: data,
						serverData: data,
						filteredData: data,
						uniqueValues,
						processing: false,
						isLoading: false
					}
		);
	}
	return {
		subscribe,
		setPortfolioPage,
		initializeForRoute,
		setDefaultSort,
		setSortField,
		setSortDirection,
		setFilter,
		setFilters,
		clearFiltersByKeys,
		setShowWholesale,
		setSupplierScope,
		setIncludeUnstocked,
		setSort,
		toggleSort,
		clearFilters,
		getFilterableColumns,
		filteredData,
		loadPage,
		loadNextPage,
		loadPrevPage,
		fetchServerData,
		fetchUniqueValues
	};
}

// Create the filter store instance
export const filterStore = createFilterStore();

// Create a derived store for the filtered data
export const filteredData = derived(filterStore, ($filterStore) => $filterStore.filteredData);

// Create a derived store that emits a notification when filters change
export const filterChangeNotifier = derived(
	filterStore,
	($filterStore) => $filterStore.changeCounter
);
