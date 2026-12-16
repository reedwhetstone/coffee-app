import { render, screen } from '@testing-library/svelte';
import { it, expect, vi } from 'vitest';
import { costReport } from '$lib/server/costReport';
import CostReport from './CostReport.svelte';
import { load } from './+page.server';

const now = Date.parse('2026-12-16T00:15:00Z');
const rows = (counts: number[]) =>
	counts.map((events, i) => ({
		events,
		eventName: 'roast_cost_v1_search_' + ['landing', 'edit', 'result', 'catalog', 'offer'][i],
		visitorId: 'never display'
	}));
const mockRead = (data: unknown) => vi.fn(async () => Response.json({ data }));

it('only reads complete UTC cohorts, exposes aggregate counts and correct denominators', async () => {
	const request = vi.fn(async (input: RequestInfo | URL) => {
		const url = new URL(String(input));
		expect(url.hostname).toBe('api.vercel.com');
		expect(url.searchParams.get('filter')).toContain('eventData/cohort eq');
		return Response.json({
			data: url.searchParams.get('filter')?.includes('2026-12-14') ? rows([10, 8, 4, 3, 2]) : []
		});
	});
	const report = await costReport(now, request, 'private-token');
	expect(request).toHaveBeenCalledTimes(7);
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
it('distinguishes zero observed events, stale, inconsistent, partial and inaccessible data', async () => {
	const empty = mockRead([]);
	expect((await costReport(now, empty, '')).status).toBe('disconnected');
	expect(empty).not.toHaveBeenCalled();
	expect((await costReport(now, empty, 'key')).status).toBe('empty');
	empty.mockResolvedValueOnce(Response.json({ data: rows([1]) }));
	expect((await costReport(now, empty, 'key')).status).toBe('stale');
	expect((await costReport(now, mockRead(rows([1, 2])), 'key')).status).toBe('inconsistent');
	expect((await costReport(now, mockRead([{ eventName: 'Others', count: 2 }]), 'key')).status).toBe(
		'unavailable'
	);
	const good = mockRead(rows([4, 2, 1])).mockRejectedValueOnce(new Error('timeout'));
	const report = await costReport(now, good, 'key');
	expect(report).toMatchObject({ status: 'partial', daysRead: 6, missing: ['2026-12-08'] });
	render(CostReport, { report });
	expect(screen.queryByText(/%/)).toBeNull();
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
