/**
 * Reference matcher for ADR-021. It reproduces the counts in this folder and is
 * the behaviour the scraper port has to match. It is not application code.
 *
 * Usage: node matcher.mjs rows.json
 * rows.json is an array of { id, cupping_notes, description_short, description_long }.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MAX_NOTES = 5;
const list = JSON.parse(readFileSync(new URL('./flavor-notes.json', import.meta.url), 'utf8'));

const notes = new Map();
const lookup = new Map();
for (const phrase of list.ignored_phrases) lookup.set(phrase, null);
for (const group of list.groups) {
	for (const note of group.notes) {
		notes.set(note.code, { ...note, group: group.code, general: new Set(note.general_aliases) });
		for (const alias of note.aliases) if (!lookup.has(alias)) lookup.set(alias, note.code);
	}
}
const cuppingOnly = new Set(list.cupping_notes_only);
const longest = Math.max(...[...lookup.keys()].map((phrase) => phrase.split(' ').length));

const NEGATED =
	/\b(no|not|without|never|lacks?|lacking|isn't|aren't|don't|nothing|zero|less|compared to|compared with|free of|rather than|instead of)( \w+){0,2} $/;
const TASTE_CUE =
	/\b(notes? of|tasting notes?|cup(ping)? notes?|flavou?rs?|aromas?|aromatics?|fragrance|tastes? (of|like)|hints? of|tones?|undertones?|overtones?|accents?|nuances?|aftertaste|finish(es)?|sweetness|acidity|cup profile|in the cup|palate|mouthfeel)\b/i;
const STRONG_CUE =
	/\b(notes? of|tasting notes?|cupping notes?|hints? of|flavou?rs? of|aromas? of|tastes? (of|like)|cup notes?)\b/i;
const FARM_OR_PROCESS =
	/\b(ferment(ed|ation|ing)?|pulp(ed|ing)?|dr(y|ied|ying) (on|in|beds|patios?|for)|patios?|raised beds|parchment|farmers?|hectares?|harvest(ed|ing)?|picked|pickers|mills?|washing station|intercropp?ed|shade|trees?|grown|soils?|altitude|masl|varietals?|cooperative|exporters?|tanks?|mucilage|hybrid|export(s|ed)?|crops?|cultivates?|solvent|decaf process)\b/i;
/** Statements about a place or a class of coffee, not about this lot. */
const GENERAL_CLAIM =
	/\b(tends? to|typical(ly)?|generally|traditionally|usually|often|coffees? (alike )?(from|of|in) (this|the|these) (area|region|country|zone)s?|(area|region|district|department|zone|country)s? (is|are|has|have) (known|famous|prized)|coffees of|naturals from|region's|world's|compared (to|with)|districts?|curated from)\b/i;

/** Lowercase, accents removed, hyphens as spaces; keeps the source index of every character. */
function normalize(source) {
	let text = '';
	const index = [];
	for (let i = 0; i < source.length; i++) {
		const plain = source[i]
			.normalize('NFD')
			.replace(/[\u0300-\u036f]/g, '')
			.toLowerCase()
			.replace(/[’‘`]/g, "'");
		for (const ch of plain) {
			const out = /[a-z0-9']/.test(ch) ? ch : /[\s\-‐‑‒–]/.test(ch) ? ' ' : '|';
			if (out === ' ' && text.endsWith(' ')) continue;
			text += out;
			index.push(i);
		}
	}
	return { text, index };
}

/** Every listed note in the text, longest phrase first, with the supplier's exact words. */
export function matchText(source, isCuppingNotes) {
	const { text, index } = normalize(source ?? '');
	const words = [...text.matchAll(/[a-z0-9']+/g)].map((m) => ({
		word: m[0].replace(/^'+|'+$/g, ''),
		start: m.index,
		end: m.index + m[0].length
	}));
	const hits = [];
	for (let i = 0; i < words.length; ) {
		let used = 1;
		for (let n = Math.min(longest, words.length - i); n > 0; n--) {
			const { start } = words[i];
			const { end } = words[i + n - 1];
			if (text.slice(start, end).includes('|')) continue;
			const phrase = words
				.slice(i, i + n)
				.map((w) => w.word)
				.join(' ');
			if (!lookup.has(phrase)) continue;
			used = n;
			const code = lookup.get(phrase);
			if (code === null || (!isCuppingNotes && cuppingOnly.has(phrase))) break;
			const last = index[end - 1];
			const isScore = /^[^a-z0-9]*\d+(\.\d+)?\s*\/\s*\d/i.test(source.slice(last + 1, last + 14));
			if (!isScore && !NEGATED.test(text.slice(Math.max(0, start - 30), start))) {
				hits.push({ code, phrase, quote: source.slice(index[start], last + 1) });
			}
			break;
		}
		i += used;
	}
	return hits;
}

const distinct = (hits) => new Set(hits.map((hit) => hit.code)).size;

/**
 * The sentences of a description that say what this lot tastes like. Each is an exact slice of
 * the source. Match them one at a time: joined, a phrase could span words that were apart.
 */
export function tasteSentences(description) {
	return (description ?? '').split(/(?<=[.!?])\s+|[\r\n•|]+/).filter((sentence) => {
		if (GENERAL_CLAIM.test(sentence)) return false;
		const aboutFarm = FARM_OR_PROCESS.test(sentence);
		if (TASTE_CUE.test(sentence)) return !aboutFarm || STRONG_CUE.test(sentence);
		return !aboutFarm && distinct(matchText(sentence, false)) >= 2;
	});
}

export function pickNotes(row, limit = MAX_NOTES) {
	const hits = matchText(row.cupping_notes, true).map((h) => ({ ...h, field: 'cupping_notes' }));
	if (distinct(hits) < 3) {
		for (const field of ['description_short', 'description_long']) {
			for (const sentence of tasteSentences(row[field])) {
				hits.push(...matchText(sentence, false).map((h) => ({ ...h, field })));
			}
		}
	}
	const first = new Map();
	for (const hit of hits) if (!first.has(hit.code)) first.set(hit.code, hit);
	const specific = new Set(
		hits.filter((hit) => !notes.get(hit.code).general.has(hit.phrase)).map((hit) => hit.code)
	);
	return [...first.values()]
		.filter(
			({ code }) => specific.has(code) || !notes.get(code).replaced_by.some((c) => first.has(c))
		)
		.slice(0, limit)
		.map(({ code, quote, field }) => ({ code, quote, field }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const rows = JSON.parse(readFileSync(process.argv[2], 'utf8'));
	const perNote = Object.fromEntries([...notes.keys()].map((code) => [code, 0]));
	let coffees = 0;
	for (const row of rows) {
		const picked = pickNotes(row);
		if (picked.length) coffees++;
		for (const { code } of picked) perNote[code]++;
	}
	console.log(JSON.stringify({ rows: rows.length, coffeesWithNotes: coffees, perNote }, null, 2));
}
