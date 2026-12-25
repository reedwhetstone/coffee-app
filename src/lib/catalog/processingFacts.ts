import { getDecafPresentation, type DecafPresentationInput } from '$lib/catalog/decafPresentation';
import {
	formatProcessDisplayValue,
	normalizeProcessDisplayValue
} from '$lib/catalog/processDisplay';
import { dryingDisplay } from '$lib/catalog/taxonomyDisplay';

/** What one coffee's listing says about its processing, in the words the site shows. */
export interface ProcessingFacts {
	method: string | null;
	fermentation: string | null;
	fermentationTime: string | null;
	drying: string | null;
	added: string | null;
	decafMethod: string | null;
	/** Written by Purveyors from the supplier's listing. Never show it as a quotation. */
	summary: string | null;
}

interface ProcessingFields {
	processing?: string | null;
	processing_base_method?: string | null;
	fermentation_type?: string | null;
	fermentation_duration_hours?: number | null;
	process_additives?: string[] | null;
	processing_notes?: string | null;
	drying_method?: string | null;
}

export const ADDED_INGREDIENT_LABELS: Record<string, string> = {
	fruit: 'Fruit',
	yeast: 'Yeast',
	hops: 'Hops',
	spice: 'Spices',
	botanical: 'Botanicals',
	mossto: 'Coffee cherry juice (mossto)',
	'starter-culture': 'Starter culture',
	other: 'Other'
};

/** Exactly three days falls in the last band. */
export const FERMENTATION_TIMES = [
	{ value: 'under_1_day', label: 'Under 1 day', count: 116 },
	{ value: '1_to_3_days', label: '1 to 3 days', count: 135 },
	{ value: '3_days_or_more', label: '3 days or more', count: 72 }
];

export function formatFermentationHours(hours: number | null | undefined): string | null {
	if (typeof hours !== 'number' || !Number.isFinite(hours) || hours <= 0) return null;
	const stated = `${Math.round(hours)} ${Math.round(hours) === 1 ? 'hour' : 'hours'}`;
	return hours >= 48 && hours % 24 === 0 ? `${hours / 24} days (${stated})` : stated;
}

/** "Sun-dried, raised beds": only the first name in a list keeps its capital. */
function sentence(labels: string[]): string {
	return labels
		.map((label, i) => (i === 0 ? label : label.charAt(0).toLowerCase() + label.slice(1)))
		.join(', ');
}

function formatAdded(additives: string[] | null | undefined): string | null {
	if (additives?.length === 1 && additives[0] === 'none') return 'None';
	const labels = (additives ?? []).flatMap((code) => ADDED_INGREDIENT_LABELS[code] ?? []);
	return labels.length ? sentence(labels) : null;
}

export function processingFacts(coffee: unknown): ProcessingFacts {
	const fields = (coffee ?? {}) as ProcessingFields & DecafPresentationInput;
	const decaf = getDecafPresentation(fields);
	const base = normalizeProcessDisplayValue(fields.processing_base_method);
	const listed = normalizeProcessDisplayValue(fields.processing);
	const method = base ?? (decaf.isDecaffeinated ? null : listed);
	const type = normalizeProcessDisplayValue(fields.fermentation_type);
	const drying = dryingDisplay(coffee, normalizeProcessDisplayValue(fields.drying_method)).value;
	const facts = {
		method: method && method !== 'Decaf' ? formatProcessDisplayValue(method) : null,
		fermentation: type ? formatProcessDisplayValue(type) : null,
		fermentationTime: formatFermentationHours(fields.fermentation_duration_hours),
		drying: drying
			? sentence(drying.replace(' (surface not stated)', '').split(', ')).replace(
					'african',
					'African'
				)
			: null,
		added: formatAdded(fields.process_additives),
		decafMethod: decaf.methodLabel
	};
	// A summary such as "Washed" only repeats the facts above it.
	const summary = normalizeProcessDisplayValue(fields.processing_notes);
	const known = Object.values(facts).join(' ').toLowerCase();
	const repeats = summary
		?.toLowerCase()
		.split(/[^a-z]+/)
		.every(
			(word) => !word || /^(process|processed|fully|coffee)$/.test(word) || known.includes(word)
		);
	return { ...facts, summary: repeats ? null : summary };
}
