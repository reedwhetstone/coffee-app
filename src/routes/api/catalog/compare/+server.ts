import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { COMPARE_FLAVOR_QUERY, withoutTastingScores } from '$lib/catalog/compareDisplay';
import { createParchmentServerClient } from '$lib/server/parchmentClient';

/**
 * First-party relay of Parchment's catalog comparison (GET /v1/catalog/compare) for the Cherry
 * canvas. Parchment owns the comparison rows, the per-plan coffee limits, and visibility; this
 * route only brokers the session credential, asks for the flavor notes row and leaves out the
 * older tasting scores.
 */
export const GET: RequestHandler = async (event) => {
	if (!event.locals.principal?.isAuthenticated) {
		return json({ error: 'Authentication required' }, { status: 401 });
	}
	const ids = (event.url.searchParams.get('ids') ?? '')
		.split(',')
		.map((part) => part.trim())
		.filter((part) => /^\d+$/.test(part));
	if (new Set(ids).size < 2) return json({ error: 'Choose at least two coffees' }, { status: 400 });
	const quantityRaw = Number(event.url.searchParams.get('quantityLbs') ?? '1');
	const quantityLbs = Number.isFinite(quantityRaw) && quantityRaw > 0 ? quantityRaw : 1;
	try {
		const client = await createParchmentServerClient(event, { mode: 'session' });
		const { data, error, response } = await client.catalog.compare({
			ids: ids.join(','),
			quantityLbs: String(quantityLbs),
			...COMPARE_FLAVOR_QUERY
		});
		if (response.status === 200 && data) {
			return json(
				{ ...data, data: withoutTastingScores(data.data) },
				{ headers: { 'Cache-Control': 'private, no-store' } }
			);
		}
		return json(
			{ error: error?.error?.message ?? 'Comparison is unavailable right now.' },
			{ status: [401, 403].includes(response.status) ? response.status : 502 }
		);
	} catch (err) {
		console.error('Catalog comparison relay failed:', err instanceof Error ? err.message : err);
		return json({ error: 'Comparison is unavailable right now.' }, { status: 502 });
	}
};
