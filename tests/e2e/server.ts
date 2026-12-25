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
// Invented listings: every caller sees the notes, members also see the supplier's sentence.
const flavorGroups: { code: string; label: string; notes: Record<string, string> }[] = [
	{ code: 'berry', label: 'Berry', notes: { berry: 'Berry', blueberry: 'Blueberry' } },
	{ code: 'nutty', label: 'Nuts', notes: { almond: 'Almond' } }
];
const flavors = [
	{
		codes: ['almond'],
		segments: [
			{ text: 'A quiet cup with roasted ', code: null },
			{ text: 'almond', code: 'almond' },
			{ text: '.', code: null }
		]
	},
	{
		codes: ['blueberry'],
		segments: [
			{ text: 'Our fixture lot opens with ripe ', code: null },
			{ text: 'blueberries', code: 'blueberry' },
			{ text: ' and stays sweet.', code: null }
		]
	}
];
const flavorOf = (code: string) => {
	const group = flavorGroups.find((entry) => code in entry.notes)!;
	return {
		code,
		label: group.notes[code],
		group: { code: group.code, label: group.label }
	};
};
const flavorCount = (matches: (code: string) => boolean) =>
	flavors.filter(({ codes }) => codes.some(matches)).length;
// Members only: one stated range, and one single time with nothing to confirm it.
const processes = [
	{
		processing_base_method: 'Washed',
		processing_disclosure_level: 'high_detail',
		process_additives: null,
		fermentation_duration_hours: 12,
		fermentation_hours_min: 12,
		fermentation_hours_max: 36
	},
	{
		processing_base_method: 'Natural',
		processing_disclosure_level: 'high_detail',
		process_additives: ['yeast', 'fruit'],
		fermentation_duration_hours: 96,
		fermentation_hours_min: 96,
		fermentation_hours_max: 96
	}
];
/** The choices each coffee matches, by index. */
const fermentationTimes = [['under_1_day', '1_to_3_days'], ['3_days_or_more']];
const processCounts = {
	fermentation_times: ['under_1_day', '1_to_3_days', '3_days_or_more'].map((value) => ({
		value,
		label: value,
		count: fermentationTimes.filter((times) => times.includes(value)).length
	})),
	added_ingredients: {
		any: 1,
		none: 0,
		ingredients: ['fruit', 'yeast', 'hops'].map((value) => ({
			value,
			label: value,
			count: value === 'hops' ? 0 : 1
		}))
	}
};
const comparisonRow = (key: string, label: string, values: (string | null)[]) => ({
	key,
	group: 'Process',
	label,
	values,
	relation: 'different',
	bestLotIds: []
});
const memberComparison = {
	...comparisonFixture,
	rows: [
		...comparisonFixture.rows,
		comparisonRow('fermentation_time', 'Fermentation time', [
			'12 to 36 hours',
			'4 days (96 hours)'
		]),
		comparisonRow('added_ingredients', 'Added ingredients', [null, 'Yeast, fruit'])
	]
};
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
		(/certification|growers|flavor|process/.test(include) ||
			[
				'certification',
				'grower',
				'growerMatch',
				'growerCountry',
				'flavorNote',
				'flavorGroup',
				'fermentationTime'
			].some((key) => params.has(key)))
	) {
		res.statusCode = 403;
		return send({ error: { code: 'entitlement_required', message: 'Members only' } });
	}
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
			...(include.includes('flavor')
				? {
						flavors: {
							groups: flavorGroups.map(({ code, label, notes }) => ({
								code,
								label,
								count: flavorCount((note) => note in notes),
								notes: Object.entries(notes).map(([note, name]) => ({
									code: note,
									label: name,
									count: flavorCount((entry) => entry === note)
								}))
							}))
						}
					}
				: {}),
			...(include.includes('process') ? { process: processCounts } : {}),
			...(include.includes('growers')
				? { growers: { suggestions: growerNames, unnamed_coffee_count: 12 } }
				: {})
		});
	if (path === '/v1/conversation/memory')
		return send({ data: { content: '', updatedBy: null, version: 0 } });
	if (path === '/v1/catalog') {
		const wanted = params.getAll('certification');
		const grower = params.get('grower');
		const countries = params.getAll('growerCountry');
		const times = params.getAll('fermentationTime');
		const flavorNotes = params.getAll('flavorNote');
		const flavorGroupCodes = params.getAll('flavorGroup');
		const data = coffees
			.map((c, i) => ({
				...c,
				flavor_notes: flavors[i].codes.map(flavorOf),
				...(isMember
					? {
							...sourcing[i],
							...processes[i],
							flavor_passages: [{ field: 'cupping_notes', segments: flavors[i].segments }]
						}
					: {})
			}))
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
					(times.length === 0 || times.some((time) => fermentationTimes[i].includes(time))) &&
					(flavorNotes.length + flavorGroupCodes.length === 0 ||
						flavors[i].codes
							.map(flavorOf)
							.some(
								(note) =>
									flavorNotes.includes(note.code) || flavorGroupCodes.includes(note.group.code)
							)) &&
					(!grower || (named && (countries.length === 0 || countries.includes(c.country))))
				);
			});
		const page = Number(params.get('page') ?? 1);
		const limit = Number(params.get('limit') ?? 15);
		const totalPages = Math.ceil(data.length / limit);
		return send({
			data: data.slice((page - 1) * limit, page * limit),
			pagination: {
				page,
				limit,
				total: data.length,
				totalPages,
				hasNext: page < totalPages,
				hasPrev: page > 1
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
		if (path === '/v1/catalog/compare' && url.searchParams.get('ids') === '1,2')
			return send({
				data: isViewer ? comparisonFixture : memberComparison,
				meta: { maxLots: isViewer ? 2 : 6 }
			});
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
