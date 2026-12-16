import { captureStep } from './posthog';
import { analyticsAllowed } from '$lib/stores/cookieConsent';
import { stages, journeyMs, type Source } from './costStages';

const tool = '/tools/green-to-roasted-cost';
// One document's in-memory journey. No account identifier, quote, persistent storage or cross-tab join.
type Journey = { id: string; started: number; source: Source; step: number };
let current: Journey | undefined;
let path = '';
let eligible = false;
let internal = false;
let pending = new WeakSet<Event>();
let arrived = false;

export function sourceFor(referrer: string, origin: string): Source {
	if (!referrer) return 'direct';
	try {
		const url = new URL(referrer);
		if (url.origin === origin) return 'internal';
		if (!['https:', 'http:'].includes(url.protocol)) return 'unknown';
		return /(^|\.)(google\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})|bing\.com|duckduckgo\.com|search\.yahoo\.com|ecosia\.org)$/.test(
			url.hostname
		)
			? 'search'
			: 'referral';
	} catch {
		return 'unknown';
	}
}

function clear() {
	current = undefined;
	pending = new WeakSet<Event>();
	arrived = false;
}

function active() {
	if (!eligible || !analyticsAllowed() || (current && Date.now() - current.started >= journeyMs))
		clear();
	return current;
}

function advance(step: number) {
	const j = active();
	if (!j || j.step + 1 !== step || document.visibilityState !== 'visible') return;
	j.step = step;
	// Recheck consent and expiration before the queued send. No retries after withdrawal.
	void Promise.resolve()
		.then(() => {
			if (active() === j)
				return captureStep(
					j.id,
					stages[step],
					j.source,
					new Date(j.started).toISOString().slice(0, 10)
				);
		})
		.catch(() => {
			/* Analytics is optional. */
		});
}

export function eligibility(allowed: boolean) {
	eligible =
		allowed &&
		!navigator.webdriver &&
		!/bot|crawler|spider|headless|lighthouse|preview/i.test(navigator.userAgent);
	if (!eligible) clear();
	else landing();
}

export function landing() {
	if (
		path !== tool ||
		!eligible ||
		!analyticsAllowed() ||
		document.visibilityState !== 'visible' ||
		active()
	)
		return;
	if (typeof globalThis.crypto?.randomUUID !== 'function') return;
	current = {
		id: crypto.randomUUID(),
		started: Date.now(),
		source: internal ? 'internal' : sourceFor(document.referrer, location.origin),
		step: -1
	};
	advance(0);
}

export function navigated(from: string | undefined, to: string, click?: Event) {
	path = to;
	internal = !!from;
	if (to !== '/catalog') arrived = false;
	else if (from !== '/catalog') arrived = from === tool && !!click && pending.has(click);
	pending = new WeakSet<Event>();
	landing();
}

export function edited(valid: boolean) {
	if (path !== tool) return;
	landing();
	advance(1);
	if (valid) advance(2);
}

export function browse(event: MouseEvent) {
	if (
		path !== tool ||
		event.defaultPrevented ||
		event.button ||
		event.metaKey ||
		event.ctrlKey ||
		event.shiftKey ||
		event.altKey
	)
		return;
	advance(3);
	if (active()?.step === 3) pending.add(event);
}

export function viewedOffer() {
	if (path === '/catalog' && arrived) advance(4);
}
