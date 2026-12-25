import type { ApiPlan, RequestPrincipal } from '$lib/server/principal';
import { checkRole, type UserRole } from '$lib/types/auth.types';
import { FLAVOR_FILTER_KEYS } from '$lib/catalog/urlState';
import {
	FLAVOR_PARCHMENT_PARAMS,
	PREMIUM_DISCOVERY_FILTER_KEYS,
	PREMIUM_DISCOVERY_QUERY_KEYS,
	SOURCING_PARCHMENT_PARAMS
} from '$lib/catalog/accessPolicy';

export interface CatalogAccessCapabilities {
	canViewPublicCatalog: boolean;
	canViewFullCatalog: boolean;
	canViewWholesale: boolean;
	canUseBasicFilters: boolean;
	canUseAdvancedFilters: boolean;
	canUseProcessFacets: boolean;
	/** Decaf is a signed-in discovery filter, independent of detailed process facets. */
	canUseDecafFilter: boolean;
	/**
	 * Price-per-pound range. ADR-005 (amended 2026-10-04) makes this the free
	 * Viewer level's broad filter: every signed-in session and API key.
	 */
	canUsePriceRanges: boolean;
	/** Score range: member sessions and API keys. */
	canUsePriceScoreRanges: boolean;
	canUseAdvancedSorts: boolean;
	canViewPremiumFilterMetadata: boolean;
	canUseSemanticSearch: boolean;
	canUseBeanMatching: boolean;
	/** Per-lot price history: member sessions, API keys, and Intelligence sessions. */
	canViewPriceHistory: boolean;
	canUseSavedSearches: boolean;
	canExport: boolean;
}

export interface CatalogAccessInput {
	principal: RequestPrincipal;
	apiPlan?: ApiPlan | null;
}

export type CatalogAccessDenialStatus = 401 | 403;

export interface CatalogAccessDeniedNotice {
	status: CatalogAccessDenialStatus;
	code: 'auth_required' | 'entitlement_required';
	message: string;
	deniedParams: string[];
}

export const PROCESS_FACET_FILTER_KEYS = [
	'processing_base_method',
	'fermentation_type',
	'fermentation_time',
	'process_additive',
	'has_additives',
	'processing_disclosure_level',
	'processing_confidence_min',
	// ADR-018 standardized variety, species and drying filters share this gate.
	'drying_method_code',
	'variety_code',
	'species_code',
	// ADR-021 flavor notes and groups too.
	...FLAVOR_FILTER_KEYS
] as const;

export { PREMIUM_DISCOVERY_FILTER_KEYS };

const API_PLAN_HIERARCHY: Record<ApiPlan, number> = {
	viewer: 0,
	member: 1,
	enterprise: 2
};

function apiPlanAtLeast(plan: ApiPlan | null | undefined, requiredPlan: ApiPlan): boolean {
	if (!plan) return false;
	return API_PLAN_HIERARCHY[plan] >= API_PLAN_HIERARCHY[requiredPlan];
}

function isMemberRole(role: UserRole | null | undefined): boolean {
	return checkRole(role ?? undefined, 'member');
}

function resolveSubject(input: CatalogAccessInput): {
	isAuthenticated: boolean;
	isApiKey: boolean;
	role: UserRole | null;
	apiPlan: ApiPlan | null;
} {
	return {
		isAuthenticated: input.principal.isAuthenticated,
		isApiKey: input.principal.authKind === 'api-key',
		role: input.principal.primaryAppRole,
		apiPlan: input.principal.apiPlan ?? input.apiPlan ?? null
	};
}

export function resolveCatalogAccessCapabilities(
	input: CatalogAccessInput
): CatalogAccessCapabilities {
	const subject = resolveSubject(input);
	const hasMemberSessionRole =
		!subject.isApiKey && subject.isAuthenticated && isMemberRole(subject.role);
	const hasPaidApiPlan = subject.isApiKey && apiPlanAtLeast(subject.apiPlan, 'member');
	const canUsePublicSearchLeverage = hasMemberSessionRole || subject.isApiKey;
	const canUseAccountWorkflow = hasMemberSessionRole || hasPaidApiPlan;

	return {
		canViewPublicCatalog: true,
		canViewFullCatalog: hasMemberSessionRole,
		canViewWholesale: true,
		canUseBasicFilters: true,
		canUseAdvancedFilters: canUsePublicSearchLeverage,
		canUseProcessFacets: canUsePublicSearchLeverage,
		canUsePriceRanges: subject.isAuthenticated,
		canUseDecafFilter: subject.isAuthenticated,
		canUsePriceScoreRanges: canUsePublicSearchLeverage,
		canUseAdvancedSorts: canUsePublicSearchLeverage,
		canViewPremiumFilterMetadata: canUsePublicSearchLeverage,
		canUseSemanticSearch: canUsePublicSearchLeverage,
		canUseBeanMatching: canUsePublicSearchLeverage,
		canViewPriceHistory:
			canUsePublicSearchLeverage ||
			(!subject.isApiKey && subject.isAuthenticated && input.principal.ppiAccess === true),
		canUseSavedSearches: canUseAccountWorkflow,
		canExport: canUseAccountWorkflow
	};
}

function hasNonEmptyParamValue(searchParams: URLSearchParams, key: string): boolean {
	return searchParams.getAll(key).some((value) => value.trim() !== '');
}

export function getRequestedProcessFacetParams(searchParams: URLSearchParams): string[] {
	return PROCESS_FACET_FILTER_KEYS.filter((key) => hasNonEmptyParamValue(searchParams, key));
}

export function getRequestedPremiumDiscoveryParams(searchParams: URLSearchParams): string[] {
	return PREMIUM_DISCOVERY_QUERY_KEYS.filter((key) => hasNonEmptyParamValue(searchParams, key));
}

export type CatalogParamAccess = Pick<
	CatalogAccessCapabilities,
	'canUseAdvancedFilters' | 'canUseProcessFacets'
>;

/**
 * Drops the certification, farm-or-producer and flavor params for a caller who
 * may not use them, and names the filters dropped. Parchment can answer a
 * request carrying them with a 403 for the whole request, so they are removed
 * before the call.
 */
export function stripUnentitledFilterParams<T>(
	query: Record<string, T>,
	access: CatalogParamAccess
): { query: Record<string, T>; strippedSourcing: string[]; strippedFlavor: string[] } {
	const denied = new Set<string>([
		...(access.canUseAdvancedFilters ? [] : SOURCING_PARCHMENT_PARAMS),
		...(access.canUseProcessFacets ? [] : FLAVOR_PARCHMENT_PARAMS)
	]);
	const dropped = (keys: readonly string[]) =>
		keys.filter((key) => denied.has(key) && key in query);
	return {
		query: Object.fromEntries(Object.entries(query).filter(([key]) => !denied.has(key))),
		strippedSourcing: dropped(['certification', 'grower']),
		strippedFlavor: dropped(FLAVOR_PARCHMENT_PARAMS)
	};
}

export function createCatalogAccessDeniedNotice(input: {
	isAuthenticated: boolean;
	processParams?: string[];
	decafParams?: string[];
	premiumDiscoveryParams?: string[];
	advancedSortRequested?: boolean;
}): CatalogAccessDeniedNotice | null {
	const processParams = input.processParams ?? [];
	const premiumDiscoveryParams = input.premiumDiscoveryParams ?? [];
	const advancedSortRequested = input.advancedSortRequested ?? false;
	const deniedParams = [
		...new Set([
			...processParams,
			...(input.decafParams ?? []),
			...premiumDiscoveryParams,
			...(advancedSortRequested ? ['sort'] : [])
		])
	];

	if (deniedParams.length === 0) return null;

	let authMessage = 'Some requested catalog filters or sorts require a member account.';
	let entitlementMessage =
		'Some requested catalog filters or sorts are available to members and customer API keys.';

	if (processParams.length > 0 && premiumDiscoveryParams.length === 0 && !advancedSortRequested) {
		authMessage = 'Structured process filters require a member account.';
		entitlementMessage =
			'Structured process filters are available to members and customer API keys.';
		const flavorParams: readonly string[] = [...FLAVOR_FILTER_KEYS, ...FLAVOR_PARCHMENT_PARAMS];
		if (processParams.every((param) => flavorParams.includes(param))) {
			authMessage = 'Filtering by flavor requires a member account.';
			entitlementMessage = 'Filtering by flavor is available to members.';
		}
	} else if (
		premiumDiscoveryParams.length > 0 &&
		processParams.length === 0 &&
		!advancedSortRequested
	) {
		authMessage =
			'Grade, certification, farm, elevation, and other detail filters require a member account.';
		entitlementMessage =
			'Grade, certification, farm, elevation, and other detail filters are available to members and customer API keys.';
	} else if (
		advancedSortRequested &&
		processParams.length === 0 &&
		premiumDiscoveryParams.length === 0
	) {
		authMessage = 'This sort field requires a member account.';
		entitlementMessage = 'Advanced sort fields are available to members and customer API keys.';
	}

	if (deniedParams.every((param) => input.decafParams?.includes(param))) {
		authMessage = 'Sign in with a free account to filter by decaf status.';
	}

	return {
		status: input.isAuthenticated ? 403 : 401,
		code: input.isAuthenticated ? 'entitlement_required' : 'auth_required',
		message: input.isAuthenticated ? entitlementMessage : authMessage,
		deniedParams
	};
}

export function createProcessFacetDeniedNotice(input: {
	isAuthenticated: boolean;
	deniedParams: string[];
}): CatalogAccessDeniedNotice | null {
	if (input.deniedParams.length === 0) return null;

	if (!input.isAuthenticated) {
		return {
			status: 401,
			code: 'auth_required',
			message: 'Structured process filters require a member account.',
			deniedParams: input.deniedParams
		};
	}

	return {
		status: 403,
		code: 'entitlement_required',
		message: 'Structured process filters are available to members and customer API keys.',
		deniedParams: input.deniedParams
	};
}
