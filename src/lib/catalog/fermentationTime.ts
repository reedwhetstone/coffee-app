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
	/** The time as one number. Read only when neither end is given. */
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

export function fermentationTimeText(fields: FermentationTimeFields): FermentationTimeText | null {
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
	return single === null ? null : duration(single);
}
