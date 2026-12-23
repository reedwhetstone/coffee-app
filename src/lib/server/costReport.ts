import { env } from '$env/dynamic/private';
import { captureConfigured, posthogRegion } from '$lib/analytics/posthog';
import { handoffs, journeyMs, sources, stages } from '$lib/analytics/costStages';

const day = 86_400_000;
const date = (t: number) => new Date(t).toISOString().slice(0, 10);
const steps = [...stages, ...handoffs];
const buckets = () => sources.map(() => steps.map(() => 0));
const columns = ['cohort', 'channel', 'step', 'visits'];

// The published PostHog endpoint returns one small aggregate, never visitor records.
// Handle both column-aligned and named rows. Fail closed on partial or unexpected data.
function decode(payload: unknown, dates: string[]) {
	if (
		!payload ||
		typeof payload !== 'object' ||
		!('results' in payload) ||
		!Array.isArray(payload.results) ||
		!('columns' in payload) ||
		JSON.stringify(payload.columns) !== JSON.stringify(columns) ||
		('hasMore' in payload && payload.hasMore) ||
		('has_more' in payload && payload.has_more) ||
		payload.results.length >= 500
	)
		return null;
	const groups = dates.map(buckets);
	for (const row of payload.results) {
		if (!row || typeof row !== 'object') return null;
		const [cohort, channel, step, n] = Array.isArray(row) ? row : columns.map((k) => row[k]);
		const i = sources.indexOf(channel);
		const s = steps.findIndex((name) => 'roast_cost_' + name === step);
		if (
			typeof cohort !== 'string' ||
			!/^\d{4}-\d{2}-\d{2}$/.test(cohort) ||
			i < 0 ||
			s < 0 ||
			!Number.isSafeInteger(n) ||
			n <= 0
		)
			return null;
		const index = dates.indexOf(cohort);
		if (index < 0) continue;
		if (groups[index][i][s]) return null;
		groups[index][i][s] = n;
	}
	return groups;
}

export async function costReport(
	now = Date.now(),
	request = fetch,
	config = {
		project: env.POSTHOG_PROJECT_ID?.trim(),
		key: env.POSTHOG_ENDPOINT_KEY?.trim(),
		region: posthogRegion(),
		capture: captureConfigured()
	}
) {
	// Allow one journey plus 30 minutes for ingestion before closing a UTC cohort.
	const end = Math.floor((now - journeyMs - 30 * 60_000) / day) * day;
	const dates = Array.from({ length: 7 }, (_, i) => date(end - (7 - i) * day));
	const window = { first: dates[0], last: dates[6], checked: new Date(now).toISOString() };
	const { project, key, region, capture } = config;
	if (
		!project ||
		!/^\d+$/.test(project) ||
		!key ||
		!capture ||
		(region !== 'us' && region !== 'eu')
	)
		return { ...window, status: 'disconnected' as const };
	const host = 'https://' + region + '.posthog.com';
	let groups;
	try {
		const response = await request(
			host + '/api/environments/' + project + '/endpoints/purveyors_cost_v1/run',
			{
				method: 'POST',
				headers: { authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
				body: JSON.stringify({ limit: 500 }),
				redirect: 'error',
				cache: 'no-store',
				signal: AbortSignal.timeout(4500)
			}
		);
		groups = response.ok ? decode(await response.json(), dates) : null;
	} catch {
		groups = null;
	}
	if (!groups) return { ...window, status: 'unavailable' as const };
	const totals = steps.map(() => 0);
	const bySource = buckets();
	let inconsistent = false;
	const observed: string[] = [];
	groups.forEach((rows, d) => {
		if (rows.some((row) => row.some((n) => n > 0))) observed.push(dates[d]);
		rows.forEach((row, i) =>
			row.forEach((n, s) => {
				if (s && s < stages.length && n > row[s - 1]) inconsistent = true;
				bySource[i][s] += n;
				totals[s] += n;
			})
		);
		for (const row of rows) {
			const [landing, , , , offer, exampleCatalog, exampleOffer, anyOffer] = row;
			// Offer paths can overlap, so the total is at least the larger one, not their sum.
			if (
				exampleCatalog > landing ||
				exampleOffer > exampleCatalog ||
				anyOffer > landing ||
				anyOffer < Math.max(offer, exampleOffer)
			)
				inconsistent = true;
		}
	});
	const latest = observed.at(-1) ?? null;
	const status = inconsistent
		? 'inconsistent'
		: !latest
			? 'empty'
			: latest < dates[5]
				? 'stale'
				: 'ready';
	return {
		...window,
		status,
		totals,
		bySource,
		latest,
		daysObserved: observed.length,
		projectUrl: host + '/project/' + project
	} as const;
}
export type CostReport = Awaited<ReturnType<typeof costReport>>;
