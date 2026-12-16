import { track as send } from '@vercel/analytics/sveltekit';
import { analyticsAllowed } from '$lib/stores/cookieConsent';
import { usesStandaloneShell } from '$lib/components/layout/routeShells';

function canSend() {
	return analyticsAllowed() && !usesStandaloneShell(window.location.pathname);
}

export const track: typeof send = (...args) => {
	if (canSend()) send(...args);
};

// Both SDKs retain navigation subscriptions. Check the current choice even
// after installation, and don't pass query parameters or fragments.
export function beforeSend<T extends { url: string }>(event: T) {
	if (!canSend()) return null;
	const url = new URL(event.url, window.location.origin);
	if (usesStandaloneShell(url.pathname)) return null;
	return { ...event, url: url.origin + url.pathname };
}

let started = false;
export async function startAnalytics() {
	if (started || !canSend()) return;
	const [analytics, speed] = await Promise.all([
		import('@vercel/analytics/sveltekit'),
		import('@vercel/speed-insights/sveltekit')
	]);
	if (started || !canSend()) return;
	started = true;
	analytics.injectAnalytics({ beforeSend });
	speed.injectSpeedInsights({ beforeSend });
}
