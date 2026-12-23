import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { chooseAnalytics } from '$lib/stores/cookieConsent';
import { captureStep } from './posthog';
import { browse, edited, eligibility, navigated, sourceFor, viewedOffer } from './costJourney';
vi.mock('./posthog', () => ({ captureStep: vi.fn() }));
const tool = '/tools/green-to-roasted-cost';
const catalog = '/catalog';
const names = () => vi.mocked(captureStep).mock.calls.map(([, name]) => name);
beforeEach(() => {
	vi.clearAllMocks();
	vi.spyOn(navigator, 'webdriver', 'get').mockReturnValue(false);
	vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Chrome/152');
	vi.useFakeTimers();
	vi.setSystemTime(new Date('2026-12-15T23:58:00Z'));
	chooseAnalytics('allowed');
	navigated('/', tool);
	eligibility(true);
});
afterEach(() => {
	eligibility(false);
	vi.useRealTimers();
	vi.restoreAllMocks();
});
it('deduplicates ordered steps including across midnight and back, without sending values', async () => {
	edited(false);
	edited(true);
	edited(true);
	const e = new MouseEvent('click');
	browse(e);
	navigated(tool, catalog, e);
	vi.advanceTimersByTime(5 * 60 * 1000);
	viewedOffer();
	viewedOffer();
	navigated(catalog, tool);
	await Promise.resolve();
	expect(names()).toEqual(['landing', 'edit', 'result', 'catalog', 'any_offer', 'offer']);
	const calls = vi.mocked(captureStep).mock.calls;
	expect(new Set(calls.map(([id]) => id)).size).toBe(1);
	for (const [, , source, cohort] of calls)
		expect([source, cohort]).toEqual(['internal', '2026-12-15']);
});
function openOffer() {
	const e = new MouseEvent('click');
	browse(e);
	navigated(tool, catalog, e);
	viewedOffer();
	navigated(catalog, tool);
}
it('counts example offers apart from the quote funnel and each visit once overall', async () => {
	openOffer();
	openOffer();
	await Promise.resolve();
	const example = ['landing', 'example_catalog', 'any_offer', 'example_offer'];
	expect(names()).toEqual(example);
	edited(true);
	openOffer();
	await Promise.resolve();
	expect(names()).toEqual([...example, 'edit', 'result', 'catalog', 'offer']);
	expect(new Set(vi.mocked(captureStep).mock.calls.map(([id]) => id)).size).toBe(1);
});
it('counts an offer after an invalid edit only in the overall total', async () => {
	edited(false);
	openOffer();
	await Promise.resolve();
	expect(names()).toEqual(['landing', 'edit', 'any_offer']);
});
it('a canceled click, separate navigation or new tab cannot qualify a later offer', async () => {
	edited(true);
	browse(new MouseEvent('click', { ctrlKey: true }));
	await Promise.resolve();
	expect(names()).toHaveLength(3);
	browse(new MouseEvent('click'));
	navigated(tool, catalog, new MouseEvent('click'));
	viewedOffer();
	await Promise.resolve();
	expect(names()).toHaveLength(4);
});
it('expires after 30 minutes and drops queued events on withdrawal', async () => {
	edited(true);
	await Promise.resolve();
	vi.advanceTimersByTime(1800000);
	browse(new MouseEvent('click'));
	edited(true);
	chooseAnalytics('declined');
	await Promise.resolve();
	expect(names()).toHaveLength(3);
});
it('rejects automated visits and disabled measurement', async () => {
	eligibility(false);
	vi.clearAllMocks();
	edited(true);
	const spy = vi.spyOn(navigator, 'webdriver', 'get').mockReturnValue(true);
	try {
		eligibility(true);
		edited(true);
		await Promise.resolve();
		expect(names()).toEqual([]);
	} finally {
		spy.mockRestore();
	}
});
it('keeps only broad sources', () => {
	const classify = (v: string) => sourceFor(v, 'https://www.purveyors.io');
	expect(
		[
			'',
			'https://www.google.co.uk/?q=coffee',
			'https://google.com.evil.test',
			'https://www.purveyors.io/catalog',
			'file:///private'
		].map(classify)
	).toEqual(['direct', 'search', 'referral', 'internal', 'unknown']);
});
