import { beforeEach, expect, it, vi } from 'vitest';
import { chooseAnalytics, observeChoice, syncChoice } from './stores/cookieConsent';
import { beforeSend, startAnalytics, track } from './optionalAnalytics';

const sdk = vi.hoisted(() => ({
	track: vi.fn(),
	injectAnalytics: vi.fn(),
	injectSpeedInsights: vi.fn()
}));
vi.mock('@vercel/analytics/sveltekit', () => sdk);
vi.mock('@vercel/speed-insights/sveltekit', () => sdk);
beforeEach(() => {
	localStorage.clear();
	syncChoice();
	vi.clearAllMocks();
});

it('gates all custom events, including after a cross-tab withdrawal', () => {
	const unsubscribe = observeChoice();
	try {
		track('before');
		chooseAnalytics('declined');
		track('refused');
		chooseAnalytics('allowed');
		track('accepted');
		localStorage.clear();
		window.dispatchEvent(new StorageEvent('storage', { key: null }));
		track('after');
		expect(sdk.track.mock.calls).toEqual([['accepted']]);
	} finally {
		unsubscribe();
	}
});

it('skips a pending import on withdrawal and installs each collector only once', async () => {
	chooseAnalytics('allowed');
	const pending = startAnalytics();
	chooseAnalytics('declined');
	await pending;
	expect(sdk.injectAnalytics).not.toHaveBeenCalled();
	expect(sdk.injectSpeedInsights).not.toHaveBeenCalled();
	chooseAnalytics('allowed');
	await Promise.all([startAnalytics(), startAnalytics()]);
	for (const inject of [sdk.injectAnalytics, sdk.injectSpeedInsights]) {
		expect(inject).toHaveBeenCalledTimes(1);
		expect(inject).toHaveBeenCalledWith({ beforeSend });
	}
	const event = { url: 'https://www.purveyors.io/catalog?query=private#details', type: 'pageview' };
	expect(beforeSend(event)).toEqual({ ...event, url: 'https://www.purveyors.io/catalog' });
	expect(beforeSend({ url: '/auth/cli' })).toBeNull();
	chooseAnalytics('declined');
	expect(beforeSend(event)).toBeNull();
});

it('does not transfer Vercel-only permission to PostHog and honors earlier refusals', () => {
	localStorage.setItem('purveyors:optional-analytics:v1', 'allowed');
	syncChoice();
	track('old opt in');
	localStorage.setItem('purveyors:optional-analytics:v1', 'declined');
	syncChoice();
	track('old refusal');
	expect(sdk.track).not.toHaveBeenCalled();
});
