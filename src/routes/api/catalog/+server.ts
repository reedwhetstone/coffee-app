import type { RequestHandler } from './$types';
import { jsonResponse } from '$lib/server/http';
import {
	catalogProxyErrorResponse,
	forwardCatalogUpstreamHeaders,
	proxyCatalogList
} from '$lib/server/catalogProxy';
import { MAX_CATALOG_PAGE_LIMIT } from '$lib/constants/catalog';
import { isApiKeyPrincipal, resolvePrincipal } from '$lib/server/principal';
import { resolveCatalogCredentialMode } from '$lib/server/parchmentClient';
import {
	createCatalogAccessDeniedNotice,
	resolveCatalogAccessCapabilities,
	type CatalogAccessDeniedNotice
} from '$lib/server/catalogAccess';
import { applyBffCatalogCacheHeaders, applyBffCatalogNoStore } from '$lib/server/cacheHeaders';

function withNotice(meta: unknown, notice: CatalogAccessDeniedNotice): Record<string, unknown> {
	const known: Record<string, unknown> = meta && typeof meta === 'object' ? { ...meta } : {};
	const notices: unknown[] = Array.isArray(known.notices) ? known.notices : [];
	return { ...known, notices: [...notices, notice] };
}

// First-party in-app catalog endpoint — proxies the canonical Parchment
// /v1/catalog surface for browser/SSR UI refreshes (ADR-007, PADR-0015). The
// only local logic is credential brokering plus a presentation-shaping transform
// that unwraps the canonical envelope into the `{ data, pagination }` shape
// historical app callers expect. Parchment always returns a pagination object,
// so the response is always the paginated envelope. To preserve the pre-proxy
// full-list contract for consumers that never page (e.g. the bean picker in
// src/routes/beans), an unparameterized request injects a high default limit.
export const GET: RequestHandler = async (event) => {
	const headers = new Headers();
	headers.set('X-Purveyors-Canonical-Resource', '/v1/catalog');

	// Reject a present-but-invalid Authorization header before proxying. The auth
	// hook leaves those requests anonymous, and session-mode proxying would
	// otherwise forward no credential and silently downgrade the caller.
	const principal = await resolvePrincipal(event);
	if (event.request.headers.has('Authorization') && !principal.isAuthenticated) {
		applyBffCatalogNoStore(headers);
		return jsonResponse(
			{ error: 'Authentication required', message: 'Authentication required' },
			{ status: 401, headers }
		);
	}

	let proxied: Awaited<ReturnType<typeof proxyCatalogList>>;
	try {
		proxied = await proxyCatalogList(event, {
			defaultLimit: MAX_CATALOG_PAGE_LIMIT,
			defaultShowWholesale: true,
			mode: resolveCatalogCredentialMode(event.locals),
			preferHandling: isApiKeyPrincipal(principal) ? 'inherit' : 'lenient',
			access: resolveCatalogAccessCapabilities({ principal })
		});
	} catch (error) {
		// When Parchment is unconfigured (e.g. CI/preview environments without
		// PARCHMENT_API_BASE_URL), the client factory throws ParchmentConfigError
		// before any request is made. Degrade to an empty catalog instead of a 500
		// so first-party consumers (the bean picker, dropdowns) still load — the
		// same graceful-degradation contract the catalog page applies for
		// ParchmentConfigError (see isCatalogSchemaUnavailableError in
		// src/routes/catalog/+page.server.ts). HTTP error responses from Parchment
		// are still relayed below; thrown network/proxy failures keep the catalog
		// JSON error envelope instead of falling through to SvelteKit's 500 page.
		if (error instanceof Error && error.name === 'ParchmentConfigError') {
			// Degraded empty result — do not let a shared cache persist it.
			applyBffCatalogNoStore(headers);
			return jsonResponse({ data: [], pagination: null }, { status: 200, headers });
		}
		applyBffCatalogNoStore(headers);
		const { status, body } = catalogProxyErrorResponse(error);
		return jsonResponse(body, { status, headers });
	}

	const { status, body, upstream, strippedSourcing, strippedFlavor } = proxied;
	forwardCatalogUpstreamHeaders(upstream, headers);

	if (status >= 400) {
		applyBffCatalogNoStore(headers);
		return jsonResponse(body, { status, headers });
	}

	// Session-aware cache policy: only anonymous callers get the public,
	// short-TTL projection; authenticated callers are private/no-store. See
	// $lib/server/cacheHeaders (sanctioned PADR-0015 relay exception).
	applyBffCatalogCacheHeaders(headers, principal.isAuthenticated);

	const canonical = body as { data?: unknown; pagination?: unknown; meta?: unknown };
	// Say what was left out, so the page stops showing that filter as active.
	const notice = createCatalogAccessDeniedNotice({
		isAuthenticated: principal.isAuthenticated,
		processParams: strippedFlavor,
		premiumDiscoveryParams: strippedSourcing
	});
	const legacyBody = {
		data: canonical.data,
		pagination: canonical.pagination,
		meta: notice ? withNotice(canonical.meta, notice) : canonical.meta
	};

	return jsonResponse(legacyBody, { status, headers });
};
