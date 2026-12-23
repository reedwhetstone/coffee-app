import { env } from '$env/dynamic/public';
import { analyticsAllowed } from '$lib/stores/cookieConsent';
import { type Handoff, type Source, type Stage } from './costStages';

export function posthogRegion() {
	const region = env.PUBLIC_POSTHOG_REGION;
	return region === 'eu' || region === 'us' ? region : null;
}
export function captureConfigured() {
	return !!posthogRegion() && !!env.PUBLIC_POSTHOG_PROJECT_TOKEN?.startsWith('phc_');
}

// Use the documented Capture API, not a site-wide SDK. The request has no page
// URL, referrer, account identity, default properties or persistent device ID.
export async function captureStep(
	id: string,
	stage: Stage | Handoff,
	source: Source,
	cohort: string
) {
	if (!analyticsAllowed() || !captureConfigured()) return;
	const timestamp = new Date().toISOString();
	await fetch(`https://${posthogRegion()}.i.posthog.com/i/v1/analytics/events`, {
		method: 'POST',
		credentials: 'omit',
		referrerPolicy: 'no-referrer',
		redirect: 'error',
		keepalive: true,
		headers: {
			Authorization: 'Bearer ' + env.PUBLIC_POSTHOG_PROJECT_TOKEN,
			'Content-Type': 'application/json',
			'PostHog-Sdk-Info': 'purveyors/1.0.0',
			'PostHog-Request-Id': crypto.randomUUID(),
			'PostHog-Attempt': '1',
			'PostHog-Request-Timestamp': timestamp
		},
		body: JSON.stringify({
			created_at: timestamp,
			batch: [
				{
					event: 'roast_cost_' + stage,
					uuid: crypto.randomUUID(),
					distinct_id: id,
					timestamp,
					options: { process_person_profile: false },
					// PostHog otherwise adds a location derived from the request's IP address.
					properties: { cohort, source, $geoip_disable: true }
				}
			]
		})
	});
}
