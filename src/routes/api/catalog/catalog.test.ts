import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCreateParchmentServerClient = vi.fn();
const mockCatalogList = vi.fn();
const mockResolvePrincipal = vi.fn();
const mockResolveCatalogCredentialMode = vi.fn();

vi.mock('$lib/server/parchmentClient', () => ({
	createParchmentServerClient: mockCreateParchmentServerClient,
	resolveCatalogCredentialMode: mockResolveCatalogCredentialMode
}));

vi.mock('$lib/server/principal', () => ({
	isApiKeyPrincipal: (principal: { authKind?: string }) => principal.authKind === 'api-key',
	resolvePrincipal: mockResolvePrincipal
}));

let GET: typeof import('./+server').GET;

function makeEvent(url: string, init?: RequestInit) {
	return {
		url: new URL(url),
		request: new Request(url, init),
		fetch: vi.fn(),
		locals: {}
	} as unknown as Parameters<NonNullable<typeof GET>>[0];
}

beforeEach(async () => {
	vi.resetModules();
	vi.clearAllMocks();

	mockResolvePrincipal.mockResolvedValue({ isAuthenticated: false });
	mockResolveCatalogCredentialMode.mockReturnValue('public-demo');
	mockCatalogList.mockResolvedValue({
		data: {
			data: [{ id: 1 }, { id: 2 }],
			pagination: { page: 1, limit: 15, total: 2 },
			meta: { notices: [] }
		},
		response: new Response(null, { status: 200 })
	});
	mockCreateParchmentServerClient.mockResolvedValue({
		catalog: { list: mockCatalogList }
	});

	({ GET } = await import('./+server'));
});

describe('/api/catalog route', () => {
	it.each(['true', 'false'])(
		'forwards decaf=%s and retains structured facts in browser rows',
		async (decaf) => {
			const rows = [
				{
					id: 1,
					decaffeinated: decaf === 'true',
					decafMethod: decaf === 'true' ? { code: 'swiss_water', label: 'Swiss Water' } : null
				}
			];
			mockCatalogList.mockResolvedValue({
				data: { data: rows, pagination: { total: 1 } },
				response: new Response(null, { status: 200 })
			});
			const response = await GET(makeEvent(`https://app.test/api/catalog?decaf=${decaf}`));
			expect(mockCatalogList).toHaveBeenCalledWith(expect.objectContaining({ decaf }));
			expect(await response.json()).toMatchObject({ data: rows });
		}
	);

	it('proxies through the website credential lane to Parchment', async () => {
		await GET(makeEvent('https://app.test/api/catalog?page=2&limit=10'));

		expect(mockCreateParchmentServerClient).toHaveBeenCalledWith(expect.anything(), {
			mode: 'public-demo',
			preferHandling: 'lenient'
		});
		expect(mockCatalogList).toHaveBeenCalledWith(
			expect.objectContaining({ page: '2', limit: '10', showWholesale: 'true' })
		);
	});

	it('preserves an explicit hobbyist-only catalog scope', async () => {
		await GET(makeEvent('https://app.test/api/catalog?page=1&limit=15&showWholesale=false'));

		expect(mockCatalogList).toHaveBeenCalledWith(
			expect.objectContaining({ showWholesale: 'false' })
		);
	});

	it('normalizes contradictory wholesale-only catalog scope flags', async () => {
		await GET(
			makeEvent('https://app.test/api/catalog?page=1&showWholesale=false&wholesaleOnly=true')
		);

		expect(mockCatalogList).toHaveBeenCalledWith(
			expect.objectContaining({ showWholesale: 'true', wholesaleOnly: 'true' })
		);
	});

	it('translates stable app filter aliases into the current Parchment query contract', async () => {
		await GET(
			makeEvent(
				'https://app.test/api/catalog?stocked_date=2026-07-15&stocked_days=7&sortField=stocked_date&sortDirection=asc&ids=433&ids=584'
			)
		);

		expect(mockCatalogList).toHaveBeenCalledWith(
			expect.objectContaining({
				stockedDate: '2026-07-15',
				stockedDays: '7',
				sort: 'stocked_date',
				order: 'asc',
				coffeeIds: '433,584'
			})
		);
	});

	it('leaves flavor filters out for a free account and says so', async () => {
		const link =
			'https://app.test/api/catalog?flavor_note=lemon&flavor_note=berry&flavor_group=berry&country=Kenya';
		mockResolveCatalogCredentialMode.mockReturnValue('session');
		const as = (role: string) =>
			mockResolvePrincipal.mockResolvedValue({
				isAuthenticated: true,
				authKind: 'session',
				primaryAppRole: role
			});

		as('viewer');
		const denied = await GET(makeEvent(link));
		expect(mockCatalogList.mock.calls[0][0]).toMatchObject({ country: 'Kenya' });
		for (const key of ['flavorNote', 'flavorGroup']) {
			expect(mockCatalogList.mock.calls[0][0]).not.toHaveProperty(key);
		}
		expect((await denied.json()).meta.notices).toEqual([
			expect.objectContaining({
				status: 403,
				message: 'Filtering by flavor is available to members.',
				deniedParams: ['flavorNote', 'flavorGroup']
			})
		]);

		as('member');
		await GET(makeEvent(link));
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.objectContaining({ flavorNote: ['lemon', 'berry'], flavorGroup: 'berry' })
		);
	});

	it('leaves certification and farm filters out for a free account and says so', async () => {
		const link =
			'https://app.test/api/catalog?certification=Organic&grower=Finca%20A&grower_match=exact&grower_country=Colombia&country=Kenya';
		mockResolveCatalogCredentialMode.mockReturnValue('session');
		mockResolvePrincipal.mockResolvedValue({
			isAuthenticated: true,
			authKind: 'session',
			primaryAppRole: 'viewer'
		});

		const denied = await GET(makeEvent(link));

		expect(denied.status).toBe(200);
		const sent = mockCatalogList.mock.calls[0][0];
		expect(sent).toMatchObject({ country: 'Kenya' });
		for (const key of ['certification', 'grower', 'growerMatch', 'growerCountry']) {
			expect(sent).not.toHaveProperty(key);
		}
		expect((await denied.json()).meta.notices).toEqual([
			expect.objectContaining({ status: 403, deniedParams: ['certification', 'grower'] })
		]);

		mockResolvePrincipal.mockResolvedValue({
			isAuthenticated: true,
			authKind: 'session',
			primaryAppRole: 'member'
		});
		const allowed = await GET(makeEvent(link));
		expect(mockCatalogList).toHaveBeenLastCalledWith(
			expect.objectContaining({
				certification: 'Organic',
				grower: 'Finca A',
				growerMatch: 'exact',
				growerCountry: 'Colombia'
			})
		);
		expect((await allowed.json()).meta.notices).toEqual([]);
	});

	it('unwraps the canonical envelope into the legacy paginated shape', async () => {
		const response = await GET(makeEvent('https://app.test/api/catalog?page=1&limit=15'));

		expect(response.status).toBe(200);
		expect(response.headers.get('X-Purveyors-Canonical-Resource')).toBe('/v1/catalog');
		expect(await response.json()).toEqual({
			data: [{ id: 1 }, { id: 2 }],
			pagination: { page: 1, limit: 15, total: 2 },
			meta: { notices: [] }
		});
	});

	it('uses session mode for authenticated website catalog callers', async () => {
		mockResolveCatalogCredentialMode.mockReturnValue('session');
		mockResolvePrincipal.mockResolvedValue({ authKind: 'session', isAuthenticated: true });

		await GET(makeEvent('https://app.test/api/catalog?page=1&limit=15'));

		expect(mockCreateParchmentServerClient).toHaveBeenCalledWith(expect.anything(), {
			mode: 'session',
			preferHandling: 'lenient'
		});
	});

	it('preserves strict handling for API-key catalog callers', async () => {
		mockResolveCatalogCredentialMode.mockReturnValue('session');
		mockResolvePrincipal.mockResolvedValue({ authKind: 'api-key', isAuthenticated: true });

		await GET(
			makeEvent('https://app.test/api/catalog?page=1&limit=15', {
				headers: { Authorization: 'Bearer purvey_test_key' }
			})
		);

		expect(mockCreateParchmentServerClient).toHaveBeenCalledWith(expect.anything(), {
			mode: 'session',
			preferHandling: 'inherit'
		});
	});

	it('injects the max default limit for the legacy full-list contract when unparameterized', async () => {
		await GET(makeEvent('https://app.test/api/catalog'));

		expect(mockCatalogList).toHaveBeenCalledWith(expect.objectContaining({ limit: '1000' }));
	});

	it('does not override an explicit limit', async () => {
		await GET(makeEvent('https://app.test/api/catalog?limit=25'));

		expect(mockCatalogList).toHaveBeenCalledWith(expect.objectContaining({ limit: '25' }));
	});

	it('rejects a present-but-invalid Authorization header with 401 before proxying', async () => {
		const response = await GET(
			makeEvent('https://app.test/api/catalog', {
				headers: { Authorization: 'Bearer definitely_invalid' }
			})
		);

		expect(response.status).toBe(401);
		expect(response.headers.get('X-Purveyors-Canonical-Resource')).toBe('/v1/catalog');
		expect(await response.json()).toEqual({
			error: 'Authentication required',
			message: 'Authentication required'
		});
		expect(mockCreateParchmentServerClient).not.toHaveBeenCalled();
		expect(mockCatalogList).not.toHaveBeenCalled();
	});

	it('relays upstream error bodies and status codes with the canonical resource header', async () => {
		mockCatalogList.mockResolvedValue({
			error: { error: 'Catalog schema unavailable', message: 'unavailable' },
			response: new Response(null, { status: 503 })
		});

		const response = await GET(makeEvent('https://app.test/api/catalog'));

		expect(response.status).toBe(503);
		expect(response.headers.get('X-Purveyors-Canonical-Resource')).toBe('/v1/catalog');
		expect(await response.json()).toEqual({
			error: 'Catalog schema unavailable',
			message: 'unavailable'
		});
	});

	it('degrades to an empty catalog when Parchment is unconfigured', async () => {
		// The client factory throws ParchmentConfigError before any request when
		// PARCHMENT_API_BASE_URL is unset (e.g. CI/preview). The endpoint must not
		// hard-fail: it returns an empty catalog so first-party callers still load,
		// matching the catalog page's ParchmentConfigError degradation.
		const configError = new Error('PARCHMENT_API_BASE_URL is not configured');
		configError.name = 'ParchmentConfigError';
		mockCreateParchmentServerClient.mockRejectedValue(configError);

		const response = await GET(makeEvent('https://app.test/api/catalog'));

		expect(response.status).toBe(200);
		expect(response.headers.get('X-Purveyors-Canonical-Resource')).toBe('/v1/catalog');
		expect(await response.json()).toEqual({ data: [], pagination: null });
	});

	it('returns a JSON 500 with the canonical resource header when the upstream fetch rejects', async () => {
		mockCatalogList.mockRejectedValue(new Error('network down'));

		const response = await GET(makeEvent('https://app.test/api/catalog'));

		expect(response.status).toBe(500);
		expect(response.headers.get('X-Purveyors-Canonical-Resource')).toBe('/v1/catalog');
		expect(await response.json()).toEqual({
			error: 'Failed to fetch catalog data',
			message: 'Internal server error'
		});
	});
});

describe('/api/catalog session-aware cache headers', () => {
	it('serves anonymous callers the public, short-TTL policy and keys the cache on credentials', async () => {
		mockResolvePrincipal.mockResolvedValue({ isAuthenticated: false });

		const response = await GET(makeEvent('https://app.test/api/catalog?limit=15'));

		expect(response.status).toBe(200);
		expect(response.headers.get('Cache-Control')).toBe(
			'public, s-maxage=60, stale-while-revalidate=300'
		);
		expect(response.headers.get('Vary') ?? '').toContain('Cookie');
		expect(response.headers.get('Vary') ?? '').toContain('Authorization');
	});

	it('forces private/no-store for an authenticated caller (the member-leak gate)', async () => {
		mockResolvePrincipal.mockResolvedValue({ isAuthenticated: true, authKind: 'session' });

		const response = await GET(makeEvent('https://app.test/api/catalog?limit=15'));

		expect(response.status).toBe(200);
		expect(response.headers.get('Cache-Control')).toBe('private, no-store');
		expect(response.headers.get('Vary') ?? '').not.toContain('Cookie');
	});

	it('never lets an error response be shared-cacheable', async () => {
		mockResolvePrincipal.mockResolvedValue({ isAuthenticated: false });
		mockCatalogList.mockRejectedValue(new Error('network down'));

		const response = await GET(makeEvent('https://app.test/api/catalog'));

		expect(response.status).toBe(500);
		expect(response.headers.get('Cache-Control')).toBe('private, no-store');
	});
});
