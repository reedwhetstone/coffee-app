import { mallard } from './mallard';
import {
	mockComparison,
	mockFacets,
	mockMetadataIndex,
	mockRows,
	mockTaxonomies,
	rowsFor
} from './flavorMock';
import { createServer } from 'node:http';
import { createServer as vite } from 'vite';
import { comparisonFixture } from '../../src/lib/genui/compareBrief.fixture';
const coffees = ['Brazil Lot', 'Guatemala Lot'].map((name, i) => ({
	id: i + 1,
	name,
	source: 'burman',
	country: i ? 'Guatemala' : 'Brazil',
	stocked: true,
	price_per_lb: 7 + i,
	processing: 'Washed',
	link: 'https://example.invalid/lot/' + (i + 1)
}));
// The sourcing facts are returned to members only, as in Parchment.
const sourcing = [
	{
		certifications: null,
		site: 'Fazenda Esperança',
		farmer: null,
		producer: 'Fazenda Esperança',
		cooperative: null,
		processing_site: null
	},
	{
		certifications: ['Organic', 'Fair Trade'],
		site: 'Finca La Esperanza',
		farmer: 'Ana Morales',
		producer: null,
		cooperative: null,
		processing_site: 'Beneficio San Miguel'
	}
];
const growerNames = [
	{ name: 'Beneficio San Miguel', country: 'Guatemala', kinds: ['mill'], count: 9 },
	{ name: 'Finca La Esperanza', country: 'Colombia', kinds: ['farm'], count: 4 },
	{ name: 'Finca La Esperanza', country: 'Guatemala', kinds: ['farm', 'mill'], count: 1 },
	{ name: 'Ana Morales', country: 'Guatemala', kinds: ['producer'], count: 1 },
	{ name: 'Fazenda Esperança', country: 'Brazil', kinds: ['farm', 'producer'], count: 1 },
	{ name: 'Cooperativa del Sur', country: null, kinds: ['co-op'], count: 1 }
];
const workspaces = new Map();
const upstream = createServer(async (req, res) => {
	const url = new URL(req.url!, 'http://127.0.0.1');
	const path = url.pathname;
	const id = req.headers.authorization?.replace(/^Bearer /, '');
	const user = { id, email: 'member@example.invalid', app_metadata: {}, user_metadata: {} };
	let raw = '';
	for await (const chunk of req) raw += chunk;
	const body = raw ? JSON.parse(raw) : {};
	const send = (data: unknown) => {
		res.setHeader('Content-Type', 'application/json');
		res.end(JSON.stringify(data));
	};
	const isViewer = id?.startsWith('00000000') === true;
	const isMember = !isViewer && /^[0-9a-f-]{36}$/.test(id ?? '');
	const include = url.searchParams.get('include') ?? '';
	const params = url.searchParams;
	// Parchment refuses the whole request for a free account that sends these.
	if (
		isViewer &&
		path.startsWith('/v1/catalog') &&
		(/certification|growers/.test(include) ||
			['certification', 'grower', 'growerMatch', 'growerCountry'].some((key) => params.has(key)))
	) {
		res.statusCode = 403;
		return send({ error: { code: 'entitlement_required', message: 'Members only' } });
	}
	if (path === '/v1/catalog/facets' && mockFacets(isMember)) return send(mockFacets(isMember));
	if (path === '/v1/catalog/taxonomies' && mockTaxonomies()) return send(mockTaxonomies());
	if (path.startsWith('/v1/market') && path.includes('metadata') && mockMetadataIndex(''))
		return send(mockMetadataIndex(params.get('dimension') ?? 'process'));
	if (path === '/v1/market/evidence' && mockRows)
		return send({
			data: {
				recentArrivals: [],
				recentDelistings: [],
				comparisonLots: [],
				supplierPriceRanges: [],
				supplierHealth: []
			}
		});
	if (path === '/v1/catalog/facets')
		return send({
			values: {},
			facets: include.includes('certification')
				? {
						certifications: [
							{ value: 'Organic', count: 41 },
							{ value: 'Fair Trade', count: 18 },
							{ value: 'Rainforest Alliance', count: 7 }
						]
					}
				: {},
			...(include.includes('growers')
				? { growers: { suggestions: growerNames, unnamed_coffee_count: 12 } }
				: {})
		});
	if (path === '/v1/conversation/memory')
		return send({ data: { content: '', updatedBy: null, version: 0 } });
	if (path === '/v1/catalog' && mockRows) {
		const wanted = [...params.getAll('ids'), ...params.getAll('coffeeIds')].flatMap((value) =>
			value.split(',').map(Number)
		);
		const all = rowsFor(isMember);
		const data = wanted.length ? all.filter((row) => wanted.includes(row.id)) : all.slice(0, 9);
		return send({
			data,
			pagination: {
				page: 1,
				limit: 9,
				total: wanted.length ? data.length : 3291,
				totalPages: 1,
				hasNext: false,
				hasPrev: false
			}
		});
	}
	if (path === '/v1/catalog') {
		const wanted = params.getAll('certification');
		const grower = params.get('grower');
		const countries = params.getAll('growerCountry');
		const data = coffees
			.map((c, i) => ({ ...c, ...(isMember ? sourcing[i] : {}) }))
			.filter((c, i) => {
				const { certifications, ...names } = sourcing[i];
				const named = Object.values(names).some((name) =>
					params.get('growerMatch') === 'exact'
						? name === grower
						: name?.toLowerCase().includes(grower?.toLowerCase() ?? '')
				);
				return (
					c.name.toLowerCase().includes((params.get('name') || '').toLowerCase()) &&
					(wanted.length === 0 || wanted.some((label) => certifications?.includes(label))) &&
					(!grower || (named && (countries.length === 0 || countries.includes(c.country))))
				);
			});
		return send({
			data,
			pagination: {
				page: Number(params.get('page') ?? 1),
				limit: Number(params.get('limit') ?? 15),
				total: data.length,
				totalPages: 1,
				hasNext: false,
				hasPrev: false
			}
		});
	}
	if (path === '/v1/catalog/origin-price-stats') return send({ originPriceStats: [] });
	if (id && /^[0-9a-f-]{36}$/.test(id)) {
		if (path === '/auth/v1/user') return send(user);
		if (path === '/v1/me')
			return send({
				authenticated: true,
				authKind: 'session',
				userId: id,
				sessionIdentity: user,
				appRoles: [isViewer ? 'viewer' : 'member'],
				primaryAppRole: isViewer ? 'viewer' : 'member',
				apiPlan: isViewer ? 'viewer' : 'member',
				ppiAccess: !isViewer,
				apiScopes: []
			});
		if (path === '/v1/catalog/compare' && mockRows)
			return send({
				data: mockComparison(params.get('ids')!.split(',').map(Number), 5),
				meta: { maxLots: 6 }
			});
		if (path === '/v1/catalog/compare' && url.searchParams.get('ids') === '1,2')
			return send({ data: comparisonFixture });
		const result = mallard(id, url, req.method!, body);
		if (result !== undefined) return send(result);
		const root = '/v1/conversation/workspaces';
		const now = new Date().toISOString();
		if (!workspaces.has(id))
			workspaces.set(id, {
				id: '11111111-1111-4111-8111-111111111111',
				title: 'Coffee',
				type: 'general',
				canvasState: null,
				createdAt: now,
				lastAccessedAt: now,
				resetEpoch: 0,
				canvasVersion: 0,
				summaryVersion: 0,
				nextMessageSequence: 1
			});
		const workspace = workspaces.get(id);
		if (path === root + '/' + workspace.id + '/messages') {
			workspace.nextMessageSequence += body.messages.length;
			return send({
				data: {
					inserted: body.messages.length,
					replayed: 0,
					resetEpoch: 0,
					nextMessageSequence: workspace.nextMessageSequence
				}
			});
		}
		if (path === root) return send({ data: workspace });
		if (path === root + '/' + workspace.id)
			return send({ data: { workspace, messages: [], hasMore: false } });
		if (path === root + '/' + workspace.id + '/canvas' && req.method === 'PUT') {
			if (
				body.expectedCanvasVersion !== workspace.canvasVersion ||
				body.expectedResetEpoch !== workspace.resetEpoch
			) {
				res.statusCode = 409;
				return send({ error: { message: 'Stale canvas' } });
			}
			workspace.canvasState = body.canvasState;
			workspace.canvasVersion++;
			return send({ data: workspace });
		}
	}
	console.warn('Unmapped fixture', req.method, url.pathname, url.search);
	res.statusCode = 404;
	send({ error: { message: 'Missing fixture' } });
});
upstream.listen(0, '127.0.0.1', async () => {
	const address = upstream.address();
	if (!address || typeof address === 'string') throw Error('Missing fixture address');
	const endpoint = 'http://127.0.0.1:' + address.port;
	Object.assign(process.env, {
		PUBLIC_SUPABASE_URL: endpoint,
		PUBLIC_SUPABASE_ANON_KEY: 'fixture',
		PARCHMENT_API_BASE_URL: endpoint,
		PARCHMENT_PUBLIC_DEMO_API_KEY: 'fixture'
	});
	const app = await vite({
		envFile: false,
		server: { hmr: false, watch: null, host: '127.0.0.1', strictPort: true, port: 5187 }
	});
	await app.listen();
});
