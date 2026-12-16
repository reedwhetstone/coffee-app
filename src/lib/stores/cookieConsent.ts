import { get, writable } from 'svelte/store';

// V1 covered Vercel only. Preserve refusals but ask before sharing with PostHog.
const oldKey = 'purveyors:optional-analytics:v1';
const key = 'purveyors:optional-analytics:v2';
type Choice = 'allowed' | 'declined';
const choice = writable<Choice | null>(null);
export const analyticsChoice = { subscribe: choice.subscribe };
export const analyticsAllowed = () => get(choice) === 'allowed';

export function syncChoice() {
	try {
		const stored =
			localStorage.getItem(key) ??
			(localStorage.getItem(oldKey) === 'declined' ? 'declined' : null);
		choice.set(stored === 'allowed' || stored === 'declined' ? stored : null);
	} catch {
		choice.set('declined');
	}
}

export function observeChoice() {
	syncChoice();
	function update(event: StorageEvent) {
		if (event.key === null || event.key === key || event.key === oldKey) syncChoice();
	}
	window.addEventListener('storage', update);
	window.addEventListener('pageshow', syncChoice);
	return () => {
		window.removeEventListener('storage', update);
		window.removeEventListener('pageshow', syncChoice);
	};
}

export function chooseAnalytics(value: Choice): boolean {
	try {
		localStorage.setItem(key, value);
		choice.set(value);
		return true;
	} catch {
		// If storage is unavailable, don't enable analytics or assume a saved preference.
		choice.set('declined');
		try {
			localStorage.removeItem(key);
		} catch {
			/* Storage may be inaccessible. */
		}
		return false;
	}
}
