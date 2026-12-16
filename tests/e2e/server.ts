import { mallard } from './mallard';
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
	if (path === '/v1/catalog/facets') return send({ values: {}, facets: {} });
	if (path === '/v1/conversation/memory')
		return send({ data: { content: '', updatedBy: null, version: 0 } });
	if (path === '/v1/catalog') {
		const data = coffees.filter((c) =>
			c.name.toLowerCase().includes((url.searchParams.get('name') || '').toLowerCase())
		);
		return send({ data, pagination: { total: data.length } });
	}
	if (path === '/v1/catalog/origin-price-stats') return send({ originPriceStats: [] });
	if (id && /^[0-9a-f-]{36}$/.test(id)) {
		const role = id === '11111111-1111-4111-8111-111111111698' ? 'admin' : 'member';
		if (path === '/auth/v1/user') return send(user);
		if (path === '/v1/me')
			return send({
				authenticated: true,
				authKind: 'session',
				userId: id,
				sessionIdentity: user,
				appRoles: [role],
				primaryAppRole: role,
				apiPlan: 'member',
				ppiAccess: true,
				apiScopes: []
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
		PUBLIC_POSTHOG_PROJECT_TOKEN: 'phc_local_fixture',
		PUBLIC_POSTHOG_REGION: 'us',
		POSTHOG_ENDPOINT_KEY: '',
		POSTHOG_PROJECT_ID: '',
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
