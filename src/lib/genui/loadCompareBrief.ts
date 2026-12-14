import type { UIBlock } from '$lib/types/genui';
import type { CatalogComparison } from '$lib/catalog/compareTypes';
import { buildCompareBrief, COMPARE_BRIEF_MAX_LOTS } from './compareBrief';

export type CompareBriefResult = { ok: true; block: UIBlock } | { ok: false; block: UIBlock };

/** Ids typed after `/compare`, separated by spaces or commas. Non-numeric parts are ignored. */
export function parseCompareIds(raw: string): number[] {
	const ids = raw
		.split(/[\s,]+/)
		.filter((part) => /^\d+$/.test(part))
		.map(Number);
	return [...new Set(ids)];
}

function notice(message: string): CompareBriefResult {
	return {
		ok: false,
		block: {
			type: 'error',
			version: 1,
			data: { message, retryable: false, severity: 'notice' }
		}
	};
}

/** Fetch Parchment's comparison through the first-party relay and build the canvas brief. */
export async function loadCompareBrief(
	ids: number[],
	fetchFn: typeof fetch = fetch
): Promise<CompareBriefResult> {
	if (ids.length < 2) {
		return notice(
			'Choose 2 to 4 coffees to compare: add them to the catalog compare tray, or type their ids after /compare.'
		);
	}
	if (ids.length > COMPARE_BRIEF_MAX_LOTS) {
		return notice(`A sourcing brief compares up to ${COMPARE_BRIEF_MAX_LOTS} coffees.`);
	}
	try {
		const response = await fetchFn(`/api/catalog/compare?ids=${ids.join(',')}`);
		const body = await response.json().catch(() => null);
		if (!response.ok || !body?.data) {
			return notice(
				typeof body?.error === 'string' ? body.error : 'Comparison is unavailable right now.'
			);
		}
		const block = buildCompareBrief(body.data as CatalogComparison);
		return block ? { ok: true, block } : notice('Fewer than two of those coffees are available.');
	} catch {
		return notice('Comparison is unavailable right now.');
	}
}
