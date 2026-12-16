import { render, screen } from '@testing-library/svelte';
import { it, expect, vi } from 'vitest';
import { costReport } from '$lib/server/costReport';
import CostReport from './CostReport.svelte';
import { load } from './+page.server';

const now = Date.parse('2026-12-16T00:15:00Z');
const config = { project: '123', region: 'eu', key: 'private-token', capture: true } as const;
const columns = ['cohort', 'channel', 'step', 'visits'];
const rows = (counts: number[], day = '2026-12-14') =>
	counts.map((n, i) => [
		day,
		'search',
		'roast_cost_' + ['landing', 'edit', 'result', 'catalog', 'offer'][i],
		n
	]);
const mockRead = (results: unknown) =>
	vi.fn(async () => Response.json({ columns, results, hasMore: false }));

it('uses one bounded report and exposes only closed cohorts and aggregates', async () => {
	const request = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
		expect(String(input)).toBe(
			'https://eu.posthog.com/api/environments/123/endpoints/purveyors_cost_v1/run'
		);
		expect(init?.headers).toMatchObject({ authorization: 'Bearer private-token' });
		return Response.json({
			columns,
			results: [...rows([10, 8, 4, 3, 2]), ...rows([87], '2026-12-15')],
			hasMore: false,
			visitorId: 'never display'
		});
	});
	const report = await costReport(now, request, config);
	expect(request).toHaveBeenCalledTimes(1);
	expect(report).toMatchObject({
		status: 'ready',
		first: '2026-12-08',
		last: '2026-12-14',
		totals: [10, 8, 4, 3, 2]
	});
	expect(JSON.stringify(report)).not.toMatch(/private-token|never display/);
	render(CostReport, { report });
	for (const s of ['50.0% (4 of 8)', '50.0% (2 of 4)', '20.0% (2 of 10)'])
		expect(screen.getByText(s)).toBeTruthy();
});
it('distinguishes missing credentials, no observations, stale counts and failures', async () => {
	const empty = mockRead([]);
	expect((await costReport(now, empty, { ...config, key: '' })).status).toBe('disconnected');
	expect(empty).not.toHaveBeenCalled();
	expect((await costReport(now, empty, config)).status).toBe('empty');
	const stale = [
		{ cohort: '2026-12-08', channel: 'direct', step: 'roast_cost_landing', visits: 2 }
	];
	expect((await costReport(now, mockRead(stale), config)).status).toBe('stale');
	const report = await costReport(now, mockRead(rows([1, 2])), config);
	expect(report.status).toBe('inconsistent');
	render(CostReport, { report });
	expect(screen.queryByText(/%/)).toBeNull();
	for (const request of [
		mockRead([['2026-12-14', 'direct', 'unknown', 1]]),
		mockRead([...rows([4]), ...rows([4])]),
		async () => Response.json({ columns, results: [], hasMore: true }),
		async () => new Response(null, { status: 429 }),
		async () => {
			throw Error('offline');
		}
	]) {
		expect((await costReport(now, request, config)).status).toBe('unavailable');
	}
});
it.each(['anonymous', 'member', 'admin'])(
	'checks the cookie role before fetching: %s',
	async (role) => {
		const principal =
			role === 'anonymous'
				? { authKind: 'anonymous' }
				: {
						authKind: 'session',
						source: 'cookie-session',
						session: {},
						user: { id: 'a' },
						primaryAppRole: role
					};
		const setHeaders = vi.fn();
		const result = load({ locals: { principal }, setHeaders } as unknown as Parameters<
			typeof load
		>[0]);
		if (role !== 'admin') {
			await expect(result).rejects.toMatchObject({ status: 303 });
			expect(setHeaders).not.toHaveBeenCalled();
		} else {
			await expect(result).resolves.toHaveProperty('costReport');
			expect(setHeaders).toHaveBeenCalledWith({ 'cache-control': 'private, no-store' });
		}
	}
);
