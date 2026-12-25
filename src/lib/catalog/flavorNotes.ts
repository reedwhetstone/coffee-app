/**
 * The fixed flavor notes of ADR-021 as the site shows them.
 *
 * Parchment owns the list, its labels and its counts. This module only reads
 * what a response carries, groups notes into the five color families, and
 * turns the filter control's ticks into the two filters behind it.
 */

export interface FlavorNote {
	code: string;
	label: string;
	group: { code: string; label: string };
}

/** One sentence of the supplier's text. A segment with a code holds the words behind a note. */
export interface FlavorPassage {
	segments: { text: string; code: string | null }[];
}

/** Counts from `include=flavor`: 13 groups, each with its notes. */
export interface FlavorFacetNote {
	code: string;
	label: string;
	count: number;
}
export interface FlavorFacetGroup extends FlavorFacetNote {
	notes: FlavorFacetNote[];
}

type Unknown = Record<string, unknown>;
const isObject = (value: unknown): value is Unknown => typeof value === 'object' && value !== null;
const isCoded = (value: unknown): value is Unknown & { code: string; label: string } =>
	isObject(value) && typeof value.code === 'string' && typeof value.label === 'string';

/**
 * A coffee's notes, in the supplier's order. An empty list means the listing
 * names no flavor. Null means it has not been read, or the notes did not come
 * with the coffee; the two are not told apart because neither says anything
 * about the coffee.
 */
export function flavorNotesOf(coffee: unknown): FlavorNote[] | null {
	const notes = isObject(coffee) ? coffee.flavor_notes : null;
	if (!Array.isArray(notes)) return null;
	return notes.filter((note): note is FlavorNote => isCoded(note) && isCoded(note.group));
}

/** The supplier's sentences behind the notes. Parchment sends them to members only. */
export function flavorPassagesOf(coffee: unknown): FlavorPassage[] {
	const passages = isObject(coffee) ? coffee.flavor_passages : null;
	if (!Array.isArray(passages)) return [];
	return passages.flatMap((passage) => {
		const segments = (Array.isArray(passage?.segments) ? passage.segments : []).filter(
			(segment: unknown): segment is FlavorPassage['segments'][number] =>
				isObject(segment) && typeof segment.text === 'string'
		);
		return segments.some((segment: { text: string }) => segment.text.trim() !== '')
			? [{ segments }]
			: [];
	});
}

// ── Color families ───────────────────────────────────────────────────────────

export interface FlavorFamily {
	label: string;
	/** Background class of the dot. The family or note name always says the same in words. */
	dot: string;
}

const FLOWERS: FlavorFamily = { label: 'Flowers', dot: 'bg-chart-plum' };
const FRUIT: FlavorFamily = { label: 'Fruit', dot: 'bg-chart-rust' };
const SWEET: FlavorFamily = { label: 'Sweet and spice', dot: 'bg-chart-gold' };
const ROASTED: FlavorFamily = { label: 'Chocolate, nuts and roast', dot: 'bg-chart-brown' };
const HERBAL: FlavorFamily = { label: 'Herbs, tea and earth', dot: 'bg-chart-teal' };

const FAMILY_OF_GROUP: Readonly<Record<string, FlavorFamily>> = {
	floral: FLOWERS,
	berry: FRUIT,
	citrus: FRUIT,
	fruit: FRUIT,
	dried_fruit: FRUIT,
	fermented: FRUIT,
	sweet: SWEET,
	spice: SWEET,
	nutty: ROASTED,
	chocolate: ROASTED,
	grain_roast: ROASTED,
	herbal_tea: HERBAL,
	earthy_woody: HERBAL
};

/** A group added to the list later has no family yet, so it stands under its own name. */
export function flavorFamily(group: FlavorNote['group']): FlavorFamily {
	return FAMILY_OF_GROUP[group.code] ?? { label: group.label, dot: 'bg-muted' };
}

/** Notes under their family, families in the order the supplier first names them. */
export function flavorFamilies(
	notes: readonly FlavorNote[]
): { family: FlavorFamily; notes: FlavorNote[] }[] {
	const families = new Map<string, { family: FlavorFamily; notes: FlavorNote[] }>();
	for (const note of notes) {
		const family = flavorFamily(note.group);
		const entry = families.get(family.label) ?? { family, notes: [] };
		entry.notes.push(note);
		families.set(family.label, entry);
	}
	return [...families.values()];
}

/** Shorter names for a coffee card, where three notes share a line. */
const CARD_LABELS: Readonly<Record<string, string>> = {
	mandarin: 'Mandarin',
	peach: 'Peach',
	spirits: 'Spirits',
	green_vegetal: 'Vegetal',
	cocoa: 'Cocoa',
	cola: 'Cola',
	toffee: 'Toffee',
	grain: 'Grain',
	smoky: 'Smoky'
};

export function flavorCardLabel(note: Pick<FlavorNote, 'code' | 'label'>): string {
	return CARD_LABELS[note.code] ?? note.label;
}

// ── Filter ───────────────────────────────────────────────────────────────────

/**
 * The two flavor filters. They stay separate because a group and a note can
 * share a code: `berry` is the whole group and also the note for a supplier who
 * only says "berry". A coffee matches when it has any selected note or group.
 */
export interface FlavorSelection {
	groups: string[];
	notes: string[];
}

/** "Berry (general)" for the note whose group has the same name. */
export function flavorNoteOptionLabel(
	note: Pick<FlavorFacetNote, 'label'>,
	group: Pick<FlavorFacetGroup, 'label'>
): string {
	return note.label === group.label ? `${note.label} (general)` : note.label;
}

/** A group stands for all of its notes, so choosing it replaces them. */
export function toggleFlavorGroup(
	selection: FlavorSelection,
	group: FlavorFacetGroup,
	checked: boolean
): FlavorSelection {
	const members = new Set(group.notes.map((note) => note.code));
	const groups = selection.groups.filter((code) => code !== group.code);
	return {
		groups: checked ? [...groups, group.code] : groups,
		notes: selection.notes.filter((code) => !members.has(code))
	};
}

export function toggleFlavorNote(
	selection: FlavorSelection,
	code: string,
	checked: boolean
): FlavorSelection {
	const notes = selection.notes.filter((entry) => entry !== code);
	return { ...selection, notes: checked ? [...notes, code] : notes };
}

/**
 * The groups to list for a search. A group found by its own name lists every
 * note; otherwise it lists only the notes that match.
 */
export function searchFlavorGroups(
	groups: readonly FlavorFacetGroup[],
	search: string
): FlavorFacetGroup[] {
	const needle = search.trim().toLowerCase();
	if (!needle) return [...groups];
	const matches = (label: string) => label.toLowerCase().includes(needle);
	return groups.flatMap((group) => {
		if (matches(group.label)) return [group];
		const notes = group.notes.filter((note) => matches(note.label));
		return notes.length > 0 ? [{ ...group, notes }] : [];
	});
}

/** Checks the `flavors` block of a facets response. Null when Parchment did not send it. */
export function readFlavorFacet(response: unknown): FlavorFacetGroup[] | null {
	const flavors = isObject(response) ? response.flavors : null;
	const groups = isObject(flavors) ? flavors.groups : null;
	if (!Array.isArray(groups)) return null;
	const counted = (value: unknown): value is FlavorFacetNote =>
		isCoded(value) && typeof value.count === 'number';
	return groups.filter(counted).map((group) => {
		const notes = (group as { notes?: unknown }).notes;
		return {
			code: group.code,
			label: group.label,
			count: group.count,
			notes: (Array.isArray(notes) ? notes : [])
				.filter(counted)
				.map(({ code, label, count }) => ({ code, label, count }))
		};
	});
}
