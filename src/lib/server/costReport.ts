import { env } from '$env/dynamic/private';
import { eventName, journeyMs, prefix, sources, stages } from '$lib/analytics/costStages';

const day = 86_400_000;
const date = (start: number) => new Date(start).toISOString().slice(0, 10);
const counters = () => stages.map(() => 0);
const buckets = () => sources.map(() => counters());
const names = sources.flatMap((source, i) =>
	stages.map((_, step) => ({ name: eventName(source, step), i, step }))
);

// Only accept labeled event totals, never visitors or an unrecognized metric.
// Reject unexpected groups (including "Others") instead of silently losing a source.
function decode(payload: unknown) {
	if (
		!payload ||
		typeof payload !== 'object' ||
		!('data' in payload) ||
		!Array.isArray(payload.data)
	)
		return null;
	const seen = new Set<string>();
	const counts = buckets();
	for (const row of payload.data) {
		const key = names.find((k) => k.name === row?.eventName);
		if (!key || seen.has(key.name)) return null;
		const n = row.events ?? row.totalEvents ?? row.count;
		if (!Number.isSafeInteger(n) || n < 0) return null;
		counts[key.i][key.step] = n;
		seen.add(key.name);
	}
	return counts;
}

async function readDay(start: number, token: string, request: typeof fetch) {
	const url = new URL('https://api.vercel.com/v1/query/web-analytics/events/aggregate');
	// Group by landing date even if the offer opens after midnight. Separate days
	// keep the group limit bounded and distinguish failed reads from empty days.
	url.search = new URLSearchParams({
		projectId: 'coffee-app',
		slug: 'reedwhetstones-projects',
		by: 'eventName',
		limit: '30',
		since: String(start),
		until: String(start + day + journeyMs - 1),
		filter:
			"environment eq 'production' and startswith(eventName, '" +
			prefix +
			"') and eventData/cohort eq '" +
			date(start) +
			"'"
	}).toString();
	try {
		const response = await request(url, {
			headers: { authorization: 'Bearer ' + token },
			redirect: 'error',
			cache: 'no-store',
			signal: AbortSignal.timeout(3000)
		});
		if (!response.ok) return null;
		return decode(await response.json());
	} catch {
		return null;
	}
}

export async function costReport(
	now = Date.now(),
	request = fetch,
	token = env.VERCEL_ANALYTICS_READ_TOKEN?.trim()
) {
	// Only closed cohorts, with time for the final journey and ingestion.
	const end = Math.floor((now - journeyMs - 30 * 60_000) / day) * day;
	const starts = Array.from({ length: 7 }, (_, i) => end - (7 - i) * day);
	const window = {
		first: date(starts[0]),
		last: date(end - day),
		checked: new Date(now).toISOString()
	};
	if (!token) return { ...window, status: 'disconnected' as const };
	const days = await Promise.all(starts.map((t) => readDay(t, token, request)));
	const missing: string[] = [];
	const totals = counters();
	const bySource = buckets();
	let inconsistent = false;
	const observed: string[] = [];
	days.forEach((groups, d) => {
		if (!groups) {
			missing.push(date(starts[d]));
			return;
		}
		groups.forEach((row, i) =>
			row.forEach((n, s) => {
				if (s && n > row[s - 1]) inconsistent = true;
				if (n) observed.push(date(starts[d]));
				bySource[i][s] += n;
				totals[s] += n;
			})
		);
	});
	if (missing.length === days.length) return { ...window, status: 'unavailable' as const };
	const latest = observed.at(-1) ?? null;
	const status = missing.length
		? 'partial'
		: inconsistent
			? 'inconsistent'
			: !latest
				? 'empty'
				: latest < date(end - 2 * day)
					? 'stale'
					: 'ready';
	return {
		...window,
		status,
		totals,
		bySource,
		missing,
		latest,
		daysRead: days.length - missing.length
	} as const;
}
export type CostReport = Awaited<ReturnType<typeof costReport>>;
