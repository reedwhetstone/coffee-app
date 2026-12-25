import { getDecafPresentation, type DecafPresentationInput } from '$lib/catalog/decafPresentation';
import {
	formatProcessDisplayValue,
	isFarmProcessFacetOption,
	normalizeProcessDisplayValue
} from '$lib/catalog/processDisplay';
import { dryingDisplay } from '$lib/catalog/taxonomyDisplay';

/** What one coffee's listing says about its processing, in the words the site shows. */
export interface ProcessingFacts {
	method: string | null;
	decafMethod: string | null;
	fermentation: string | null;
	fermentationTime: string | null;
	drying: string | null;
	added: string | null;
	/** Written by Purveyors from the supplier's listing. Never show it as a quotation. */
	summary: string | null;
	/** False when Purveyors has not read this listing's processing yet, so silence proves nothing. */
	listingRead: boolean;
}

interface ProcessingFields extends DecafPresentationInput {
	processing_base_method?: string | null;
	fermentation_type?: string | null;
	fermentation_duration_hours?: number | null;
	process_additives?: string[] | null;
	processing_notes?: string | null;
	processing_disclosure_level?: string | null;
	drying_method?: string | null;
}

/**
 * Internal levels, in plain words, for saved links that still filter by them and for the
 * comparison row that still reports them (ADR-004). Nothing new should offer them.
 */
export const PROCESSING_LEVEL_LABELS: Record<string, string> = {
	none: 'Nothing',
	label_only: 'Name only',
	structured: 'Method or drying',
	narrative: 'Longer description',
	high_detail: 'Fermentation time or added ingredients'
};

const MOSSTO_LABEL = 'Coffee cherry juice (mossto)';

const ADDED_INGREDIENT_LABELS: Record<string, string> = {
	fruit: 'Fruit',
	yeast: 'Yeast',
	hops: 'Hops',
	spice: 'Spices',
	botanical: 'Botanicals',
	mossto: MOSSTO_LABEL,
	'starter-culture': 'Starter culture',
	other: 'Other'
};

export function formatAddedIngredient(code: string): string {
	return ADDED_INGREDIENT_LABELS[code] ?? formatProcessDisplayValue(code);
}

export function formatFermentationType(value: string): string {
	return value.trim().toLowerCase() === 'mossto' ? MOSSTO_LABEL : formatProcessDisplayValue(value);
}

/**
 * Parchment gives the processing fields to members only. A public row leaves them out, so an
 * absent field means "not shown to this viewer", never "the supplier does not say".
 */
export function hasProcessingDetails(coffee: unknown): boolean {
	return typeof coffee === 'object' && coffee !== null && 'processing_base_method' in coffee;
}

const RANGE =
	/(up to\s+)?(\d+(?:\.\d+)?)(?:\s*(?:-|–|—|to|or)\s*(\d+(?:\.\d+)?))?[\s-]*(hours?|hrs?|h|days?)\b/gi;
const OTHER_STAGE =
	/\b(?:dry|dries|dried|drying|dr[iy]ers?|sun-?dried|sundried|rest\w*|soak\w*|stabili\w*)\b/i;
/** "Between 42 and 72 hours" is a range too. */
const BETWEEN = /\bbetween\s+(\d+(?:\.\d+)?)\s+and\s+(?=\d)/gi;
const FERMENTING = /ferment|macerat|anaerobic/i;
/** "Dry" fermentation is fermentation without water, not drying. */
const WITHOUT_WATER =
	/\bdry[- ](ferment)|\b(ferment(?:ed|ation)) dry\b|\b(hours) dry(?=\s*(?:[;,.]|$))/gi;
const JOIN = String.raw`\b(?:and|then|before|after|until|with|followed\s+by|prior\s+to)\b`;
const SENTENCE_BREAK = String.raw`[;,]|\.(?!\d)`;
const STAGE_BREAKS = [
	SENTENCE_BREAK,
	// "... then dried on raised beds": a joining word that leads into another stage.
	String.raw`(?=${JOIN}(?:(?!${JOIN}|${SENTENCE_BREAK}).)*?${OTHER_STAGE.source})`,
	// "... after 36 hours of fermentation", but not "rested 2 days before pulping to start
	// fermentation", where the earlier time is the fermentation.
	String.raw`(?=${JOIN}(?:(?!${JOIN}|${SENTENCE_BREAK}|\bto\s+[a-z]).)*?(?:${FERMENTING.source}))`
];
const STAGE_BREAK = new RegExp(STAGE_BREAKS.join('|'), 'i');

/**
 * The time in words. The stored hours are one number even when the supplier gave a range, and
 * they can be its low end, middle or top. So the range is shown when the description states it,
 * an exact time only when the description states that same time, and "about" otherwise.
 */
function fermentationTime(
	hours: number | null | undefined,
	notes: string | null
): { full: string; short: string } | null {
	if (typeof hours !== 'number' || !Number.isFinite(hours) || hours <= 0) return null;
	let exact = false;
	let range: string | null = null;
	// Each time belongs to the stage named beside it, however the sentence is punctuated.
	const clauses = (notes ?? '')
		.replace(WITHOUT_WATER, '$1$2$3')
		.replace(BETWEEN, '$1 to ')
		.split(STAGE_BREAK);
	for (const clause of clauses) {
		const fermenting = !OTHER_STAGE.test(clause);
		for (const [, upTo, low, high, unit] of clause.matchAll(RANGE)) {
			const scale = unit.toLowerCase().startsWith('d') ? 24 : 1;
			const words = scale === 24 ? 'days' : 'hours';
			if (!upTo && !high)
				exact ||= Number(low) * scale === hours && (fermenting || FERMENTING.test(clause));
			else if (!fermenting) continue;
			else if (upTo && !high && Number(low) * scale === hours) range ??= `Up to ${low} ${words}`;
			else if (
				high &&
				FERMENTING.test(clause) &&
				Number(low) * scale <= hours &&
				hours <= Number(high) * scale
			)
				range ??= `${low} to ${high} ${words}`;
		}
	}
	if (range) return { full: range, short: range };

	const rounded = Math.round(hours * 10) / 10;
	const stated = `${rounded} ${rounded === 1 ? 'hour' : 'hours'}`;
	const inDays = hours >= 48 && hours % 24 === 0;
	const about = exact ? '' : 'About ';
	return {
		full: about + (inDays ? `${hours / 24} days (${stated})` : stated),
		short: about + (inDays ? `${hours / 24} days` : stated)
	};
}

/** "Sun-dried, raised beds": only the first name in a list keeps its capital. */
function sentence(labels: string[]): string {
	return labels
		.map((label, index) =>
			index === 0 || label.startsWith('African')
				? label
				: label.charAt(0).toLowerCase() + label.slice(1)
		)
		.join(', ');
}

function formatAdded(additives: string[] | null | undefined): string | null {
	if (additives?.length === 1 && additives[0] === 'none') return 'None';
	const labels = (additives ?? [])
		.filter((code) => code !== 'none' && normalizeProcessDisplayValue(code) !== null)
		.map(formatAddedIngredient);
	return labels.length ? sentence(labels) : null;
}

function readMethod(fields: ProcessingFields): string | null {
	const base = normalizeProcessDisplayValue(fields.processing_base_method);
	// A decaf coffee still has a farm method. Only a label that itself names decaffeination is
	// left to the decaf badge.
	const listed =
		getDecafPresentation(fields).isDecaffeinated && !isFarmProcessFacetOption(fields.processing)
			? null
			: normalizeProcessDisplayValue(fields.processing);
	const method = base ?? listed;
	return method && method !== 'Decaf' ? formatProcessDisplayValue(method) : null;
}

function readFermentation(fields: ProcessingFields): string | null {
	const type = normalizeProcessDisplayValue(fields.fermentation_type);
	return type ? formatFermentationType(type) : null;
}

export function processingFacts(coffee: unknown): ProcessingFacts {
	const fields = (coffee ?? {}) as ProcessingFields;
	const notes = normalizeProcessDisplayValue(fields.processing_notes);
	const drying = dryingDisplay(coffee, normalizeProcessDisplayValue(fields.drying_method)).value;
	const facts = {
		method: readMethod(fields),
		decafMethod: getDecafPresentation(fields).methodLabel,
		fermentation: readFermentation(fields),
		fermentationTime: fermentationTime(fields.fermentation_duration_hours, notes)?.full ?? null,
		drying: drying
			? sentence(formatProcessDisplayValue(drying).replace(' (surface not stated)', '').split(', '))
			: null,
		added: formatAdded(fields.process_additives)
	};
	// A summary such as "Washed" only repeats the facts above it.
	const known = new Set(
		Object.values(facts)
			.join(' ')
			.toLowerCase()
			.split(/[^a-z0-9]+/)
	);
	const repeats = (notes ?? '')
		.toLowerCase()
		.split(/[^a-z0-9]+/)
		.every((word) => !word || /^(process|processed|fully|coffee)$/.test(word) || known.has(word));
	return {
		...facts,
		summary: repeats ? null : notes,
		listingRead: Boolean(fields.processing_disclosure_level)
	};
}

/** One line for a summary: "Natural, anaerobic, 4 days". A public row yields the method alone. */
export function processingLine(coffee: unknown): string | null {
	const fields = (coffee ?? {}) as ProcessingFields;
	const method = readMethod(fields);
	const fermentation = readFermentation(fields);
	const parts = [
		method,
		// A listed name such as "Anaerobic Natural" already says it.
		fermentation && !method?.toLowerCase().includes(fermentation.toLowerCase())
			? fermentation
			: null,
		fermentationTime(
			fields.fermentation_duration_hours,
			normalizeProcessDisplayValue(fields.processing_notes)
		)?.short
	].filter((part): part is string => Boolean(part));
	return parts.length
		? parts.map((part, index) => (index === 0 ? part : part.toLowerCase())).join(', ')
		: null;
}
