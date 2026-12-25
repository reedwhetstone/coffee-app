import { getDecafPresentation, type DecafPresentationInput } from '$lib/catalog/decafPresentation';
import {
	formatProcessDisplayValue,
	isFarmProcessFacetOption,
	normalizeProcessDisplayValue
} from '$lib/catalog/processDisplay';
import { fermentationTimeText, type FermentationTimeFields } from '$lib/catalog/fermentationTime';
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

interface ProcessingFields extends DecafPresentationInput, FermentationTimeFields {
	processing_base_method?: string | null;
	fermentation_type?: string | null;
	process_additives?: string[] | null;
	processing_notes?: string | null;
	processing_disclosure_level?: string | null;
	drying_method?: string | null;
}

/**
 * Internal levels, in plain words, for saved links that still filter by them (ADR-004).
 * Nothing new should offer them.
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

/** Drying labels joined with commas, as one phrase: "Sun-dried, raised beds". */
export function formatDrying(labels: string): string {
	return sentence(labels.replace(' (surface not stated)', '').split(', '));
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
		fermentationTime: fermentationTimeText(fields, notes)?.full ?? null,
		drying: drying ? formatDrying(formatProcessDisplayValue(drying)) : null,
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
		fermentationTimeText(fields, normalizeProcessDisplayValue(fields.processing_notes))?.short
	].filter((part): part is string => Boolean(part));
	return parts.length
		? parts.map((part, index) => (index === 0 ? part : part.toLowerCase())).join(', ')
		: null;
}
