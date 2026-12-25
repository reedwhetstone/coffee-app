/**
 * How long a coffee fermented, in the words every page uses. Parchment owns the stored range,
 * the filter's edges and the comparison row (parchment-api docs/catalog-fermentation-time.md).
 */

/** The filter's choices, in Parchment's codes. Any-of: a range can match more than one. */
export const FERMENTATION_TIME_CHOICES = [
	{ value: 'under_1_day', label: 'Under 1 day' },
	{ value: '1_to_3_days', label: '1 to 3 days' },
	{ value: '3_days_or_more', label: '3 days or more' }
] as const;

export function fermentationTimeLabel(code: string): string {
	return FERMENTATION_TIME_CHOICES.find((choice) => choice.value === code)?.label ?? code;
}

export interface FermentationTimeFields {
	/** Shortest and longest stated time. Shortest alone is "at least", longest alone "up to". */
	fermentation_hours_min?: number | null;
	fermentation_hours_max?: number | null;
	/** One number, which can be either end of a range. Read only when neither end is given. */
	fermentation_duration_hours?: number | null;
}

/** `full` adds the hours to a time given in days; `short` is for one-line summaries. */
export interface FermentationTimeText {
	full: string;
	short: string;
}

function readHours(value: number | null | undefined): number | null {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

const round = (hours: number) => Math.round(hours * 10) / 10;

function duration(hours: number): FermentationTimeText {
	const stated = `${round(hours)} ${hours === 1 ? 'hour' : 'hours'}`;
	if (hours < 48 || hours % 24 !== 0) return { full: stated, short: stated };
	return { full: `${hours / 24} days (${stated})`, short: `${hours / 24} days` };
}

function prefixed(prefix: string, text: FermentationTimeText): FermentationTimeText {
	return { full: `${prefix} ${text.full}`, short: `${prefix} ${text.short}` };
}

export function fermentationTimeText(
	fields: FermentationTimeFields,
	summary: string | null
): FermentationTimeText | null {
	const min = readHours(fields.fermentation_hours_min);
	const max = readHours(fields.fermentation_hours_max);
	if (min !== null && max !== null && min !== max) {
		const hours = `${round(min)} to ${round(max)} hours`;
		if (min < 48 || min % 24 !== 0 || max % 24 !== 0) return { full: hours, short: hours };
		const days = `${min / 24} to ${max / 24} days`;
		return { full: `${days} (${hours})`, short: days };
	}
	if (min === null && max !== null) return prefixed('Up to', duration(max));
	if (max === null && min !== null) return prefixed('At least', duration(min));

	const single = min ?? readHours(fields.fermentation_duration_hours);
	if (single === null) return null;
	return summaryStates(single, summary) ? duration(single) : prefixed('About', duration(single));
}

// ── Until the range repair has run ───────────────────────────────────────────
//
// Parchment sends a coffee without a stored range as an exact time, although its one number can
// be the low end, middle or top of a range. Nothing in the response tells the two apart, so an
// equal pair reads "About" unless our summary of the listing states that same time.
//
// Remove everything below, and the "About" above, once coffee-scraper's `fermentation-time`
// repair has been applied. It fills both columns for every time it can confirm, so this count
// (323 before it) falls to the coffees its log lists as "Not decided" (4 in stock expected):
//
//   select count(*) from coffee_catalog where stocked and public_coffee
//     and fermentation_duration_hours > 0
//     and fermentation_hours_min is null and fermentation_hours_max is null;

/** Parchment's comparison cell, which carries no summary to confirm a single time with. */
export function comparisonFermentationTime(value: string): string {
	return /^(?:up to|at least) | to /i.test(value) ? value : `About ${value}`;
}

const TIME =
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

/** Whether the summary gives this fermentation time, and no range that the number belongs to. */
function summaryStates(hours: number, summary: string | null): boolean {
	let stated = false;
	// Each time belongs to the stage named beside it, however the sentence is punctuated.
	const clauses = (summary ?? '')
		.replace(WITHOUT_WATER, '$1$2$3')
		.replace(BETWEEN, '$1 to ')
		.split(STAGE_BREAK);
	for (const clause of clauses) {
		const fermenting = !OTHER_STAGE.test(clause);
		for (const [, upTo, low, high, unit] of clause.matchAll(TIME)) {
			const scale = unit.toLowerCase().startsWith('d') ? 24 : 1;
			const from = Number(low) * scale;
			if (!upTo && !high) stated ||= from === hours && (fermenting || FERMENTING.test(clause));
			else if (!fermenting) continue;
			else if (upTo && !high && from === hours) return false;
			else if (high && FERMENTING.test(clause) && from <= hours && hours <= Number(high) * scale)
				return false;
		}
	}
	return stated;
}
