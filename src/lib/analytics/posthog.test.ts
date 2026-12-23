import { afterEach, expect, it, vi } from 'vitest';
import { chooseAnalytics } from '$lib/stores/cookieConsent';
import { captureStep } from './posthog';
const env = vi.hoisted(() => ({
	PUBLIC_POSTHOG_REGION: 'eu',
	PUBLIC_POSTHOG_PROJECT_TOKEN: 'phc_fixture'
}));
vi.mock('$env/dynamic/public', () => ({ env }));
afterEach(() => {
	vi.unstubAllGlobals();
	chooseAnalytics('declined');
});
it('does not send on refusal, bad region or secret in place of the public token', async () => {
	const request = vi.fn();
	vi.stubGlobal('fetch', request);
	const send = () => captureStep('synthetic', 'landing', 'search', '2026-12-15');
	chooseAnalytics('declined');
	await send();
	chooseAnalytics('allowed');
	env.PUBLIC_POSTHOG_REGION = 'invalid';
	await send();
	env.PUBLIC_POSTHOG_REGION = 'eu';
	env.PUBLIC_POSTHOG_PROJECT_TOKEN = 'phx_private';
	await send();
	expect(request).not.toHaveBeenCalled();
	env.PUBLIC_POSTHOG_PROJECT_TOKEN = 'phc_fixture';
	await send();
	expect(request).toHaveBeenCalledWith(
		'https://eu.i.posthog.com/i/v1/analytics/events',
		expect.objectContaining({
			method: 'POST',
			credentials: 'omit',
			referrerPolicy: 'no-referrer',
			redirect: 'error'
		})
	);
});
