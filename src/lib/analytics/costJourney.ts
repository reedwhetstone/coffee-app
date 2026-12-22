import { captureStep } from './posthog';
import { analyticsAllowed } from '$lib/stores/cookieConsent';
import { stages, journeyMs, type Handoff, type Source, type Stage } from './costStages';

const tool = '/tools/green-to-roasted-cost';
// One document's in-memory journey. No account identifier, quote, persistent storage or cross-tab join.
type Journey = {
	id: string;
	started: number;
	source: Source;
	step: number;
	handoffs: Set<Handoff>;
};
type Origin = 'example' | 'edited';
let current: Journey | undefined;
let path = '';
let eligible = false;
let internal = false;
let pending = new WeakMap<Event, Origin>();
let arrived: Origin | undefined;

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
	pending = new WeakMap<Event, Origin>();
	arrived = undefined;
}

function active() {
	if (!eligible || !analyticsAllowed() || (current && Date.now() - current.started >= journeyMs))
		clear();
	return current;
}

function send(j: Journey, stage: Stage | Handoff) {
	// Recheck consent and expiration before the queued send. No retries after withdrawal.
	void Promise.resolve()
		.then(() => {
			if (active() === j)
				return captureStep(j.id, stage, j.source, new Date(j.started).toISOString().slice(0, 10));
		})
		.catch(() => {
			/* Analytics is optional. */
		});
}

function advance(step: number) {
	const j = active();
	if (!j || j.step + 1 !== step || document.visibilityState !== 'visible') return;
	j.step = step;
	send(j, stages[step]);
}

function once(handoff: Handoff) {
	const j = active();
	if (!j || j.handoffs.has(handoff) || document.visibilityState !== 'visible') return;
	j.handoffs.add(handoff);
	send(j, handoff);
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
		step: -1,
		handoffs: new Set()
	};
	advance(0);
}

export function navigated(from: string | undefined, to: string, click?: Event) {
	path = to;
	internal = !!from;
	if (to !== '/catalog') arrived = undefined;
	else if (from !== '/catalog') arrived = from === tool && click ? pending.get(click) : undefined;
	pending = new WeakMap<Event, Origin>();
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
	const j = active();
	if (!j) return;
	const origin = j.step < 1 ? 'example' : 'edited';
	if (origin === 'example') once('example_catalog');
	else advance(3);
	pending.set(event, origin);
}

export function viewedOffer() {
	if (path !== '/catalog' || !arrived) return;
	const origin = arrived;
	once('any_offer');
	if (origin === 'example') once('example_offer');
	else advance(4);
}
