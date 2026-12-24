/**
 * The fixed flavor-note list of ADR-021: 13 groups, 74 notes, in list order.
 * MOCKUP: codes, labels and counts are copied from the 2026-12-24 list. In the product
 * Parchment owns the list and sends the counts.
 */
export interface FlavorFamily {
	label: string;
	/** Tailwind background class of the dot. The label always says the same thing in words. */
	dot: string;
}
export interface FlavorNote {
	code: string;
	label: string;
	/** Shorter name for a coffee card, where three notes share one line. */
	short?: string;
	count: number;
}
export interface FlavorGroup {
	code: string;
	label: string;
	count: number;
	/** The broad family that heads the note on a coffee. Related groups share one, and its hue. */
	family: FlavorFamily;
	notes: FlavorNote[];
}

const FLORAL: FlavorFamily = { label: 'Flowers', dot: 'bg-chart-plum' };
const FRUIT: FlavorFamily = { label: 'Fruit', dot: 'bg-chart-rust' };
const SWEET: FlavorFamily = { label: 'Sweet and spice', dot: 'bg-chart-gold' };
const ROASTED: FlavorFamily = { label: 'Chocolate, nuts and roast', dot: 'bg-chart-brown' };
const HERBAL: FlavorFamily = { label: 'Herbs, tea and earth', dot: 'bg-chart-teal' };

export const FLAVOR_GROUPS: FlavorGroup[] = [
	{
		code: 'floral',
		label: 'Floral',
		count: 391,
		family: FLORAL,
		notes: [
			{ code: 'floral', label: 'Floral', count: 277 },
			{ code: 'jasmine', label: 'Jasmine', count: 71 },
			{ code: 'rose', label: 'Rose', count: 31 },
			{ code: 'hibiscus', label: 'Hibiscus', count: 41 }
		]
	},
	{
		code: 'berry',
		label: 'Berry',
		count: 355,
		family: FRUIT,
		notes: [
			{ code: 'berry', label: 'Berry', count: 70 },
			{ code: 'strawberry', label: 'Strawberry', count: 82 },
			{ code: 'raspberry', label: 'Raspberry', count: 64 },
			{ code: 'blueberry', label: 'Blueberry', count: 52 },
			{ code: 'blackberry', label: 'Blackberry', count: 60 },
			{ code: 'cranberry', label: 'Cranberry', count: 42 },
			{ code: 'currant', label: 'Currant', count: 36 }
		]
	},
	{
		code: 'citrus',
		label: 'Citrus',
		count: 752,
		family: FRUIT,
		notes: [
			{ code: 'citrus', label: 'Citrus', count: 218 },
			{ code: 'orange', label: 'Orange', count: 182 },
			{ code: 'mandarin', label: 'Mandarin and tangerine', short: 'Mandarin', count: 69 },
			{ code: 'lemon', label: 'Lemon', count: 198 },
			{ code: 'lime', label: 'Lime', count: 110 },
			{ code: 'grapefruit', label: 'Grapefruit', count: 69 }
		]
	},
	{
		code: 'fruit',
		label: 'Other fruit',
		count: 991,
		family: FRUIT,
		notes: [
			{ code: 'fruity', label: 'Fruity', count: 134 },
			{ code: 'stone_fruit', label: 'Stone fruit', count: 55 },
			{ code: 'cherry', label: 'Cherry', count: 177 },
			{ code: 'peach', label: 'Peach and nectarine', short: 'Peach', count: 95 },
			{ code: 'apricot', label: 'Apricot', count: 58 },
			{ code: 'plum', label: 'Plum', count: 84 },
			{ code: 'apple', label: 'Apple', count: 202 },
			{ code: 'pear', label: 'Pear', count: 44 },
			{ code: 'grape', label: 'Grape', count: 116 },
			{ code: 'melon', label: 'Melon', count: 64 },
			{ code: 'pomegranate', label: 'Pomegranate', count: 25 },
			{ code: 'tropical', label: 'Tropical fruit', count: 144 },
			{ code: 'mango', label: 'Mango', count: 30 },
			{ code: 'pineapple', label: 'Pineapple', count: 36 }
		]
	},
	{
		code: 'dried_fruit',
		label: 'Dried fruit',
		count: 193,
		family: FRUIT,
		notes: [
			{ code: 'dried_fruit', label: 'Dried fruit', count: 89 },
			{ code: 'raisin', label: 'Raisin', count: 66 },
			{ code: 'date', label: 'Date', count: 21 },
			{ code: 'fig', label: 'Fig', count: 25 }
		]
	},
	{
		code: 'fermented',
		label: 'Wine and fermented',
		count: 199,
		family: FRUIT,
		notes: [
			{ code: 'wine', label: 'Wine', count: 129 },
			{ code: 'spirits', label: 'Rum and spirits', short: 'Rum', count: 53 },
			{ code: 'fermented', label: 'Fermented', count: 25 }
		]
	},
	{
		code: 'herbal_tea',
		label: 'Tea and herbs',
		count: 300,
		family: HERBAL,
		notes: [
			{ code: 'black_tea', label: 'Black tea', count: 95 },
			{ code: 'tea', label: 'Tea', count: 74 },
			{ code: 'lemongrass', label: 'Lemongrass', count: 26 },
			{ code: 'herbal', label: 'Herbal', count: 93 },
			{ code: 'green_vegetal', label: 'Green and vegetal', short: 'Green', count: 32 }
		]
	},
	{
		code: 'nutty',
		label: 'Nuts',
		count: 485,
		family: ROASTED,
		notes: [
			{ code: 'nutty', label: 'Nutty', count: 226 },
			{ code: 'almond', label: 'Almond', count: 171 },
			{ code: 'hazelnut', label: 'Hazelnut', count: 40 },
			{ code: 'walnut', label: 'Walnut', count: 26 },
			{ code: 'pecan', label: 'Pecan', count: 27 },
			{ code: 'peanut', label: 'Peanut', count: 28 }
		]
	},
	{
		code: 'chocolate',
		label: 'Chocolate',
		count: 1052,
		family: ROASTED,
		notes: [
			{ code: 'chocolate', label: 'Chocolate', count: 289 },
			{ code: 'milk_chocolate', label: 'Milk chocolate', count: 213 },
			{ code: 'dark_chocolate', label: 'Dark chocolate', count: 305 },
			{ code: 'cocoa', label: 'Cocoa and cacao', short: 'Cocoa', count: 326 }
		]
	},
	{
		code: 'spice',
		label: 'Spice',
		count: 335,
		family: SWEET,
		notes: [
			{ code: 'spice', label: 'Spice', count: 221 },
			{ code: 'cinnamon', label: 'Cinnamon', count: 59 },
			{ code: 'clove', label: 'Clove', count: 32 },
			{ code: 'pepper', label: 'Pepper', count: 24 },
			{ code: 'cola', label: 'Cola and root beer', short: 'Cola', count: 25 }
		]
	},
	{
		code: 'sweet',
		label: 'Sugar and vanilla',
		count: 980,
		family: SWEET,
		notes: [
			{ code: 'caramel', label: 'Caramel', count: 437 },
			{ code: 'toffee', label: 'Toffee and butterscotch', short: 'Toffee', count: 94 },
			{ code: 'brown_sugar', label: 'Brown sugar', count: 200 },
			{ code: 'cane_sugar', label: 'Cane sugar', count: 120 },
			{ code: 'molasses', label: 'Molasses', count: 81 },
			{ code: 'honey', label: 'Honey', count: 143 },
			{ code: 'maple', label: 'Maple syrup', count: 38 },
			{ code: 'vanilla', label: 'Vanilla', count: 93 },
			{ code: 'candy', label: 'Candy', count: 80 }
		]
	},
	{
		code: 'grain_roast',
		label: 'Grain and roast',
		count: 255,
		family: ROASTED,
		notes: [
			{ code: 'grain', label: 'Grain and malt', short: 'Grain', count: 115 },
			{ code: 'baked_goods', label: 'Baked goods', count: 91 },
			{ code: 'tobacco', label: 'Tobacco', count: 33 },
			{ code: 'smoky', label: 'Smoky and roasty', short: 'Smoky', count: 39 }
		]
	},
	{
		code: 'earthy_woody',
		label: 'Earth and wood',
		count: 208,
		family: HERBAL,
		notes: [
			{ code: 'earthy', label: 'Earthy', count: 126 },
			{ code: 'woody', label: 'Woody', count: 69 },
			{ code: 'savory', label: 'Savory', count: 39 }
		]
	}
];

export const FLAVOR_NOTE_BY_CODE = new Map(
	FLAVOR_GROUPS.flatMap((group) =>
		group.notes.map((note) => [note.code, { ...note, group }] as const)
	)
);

/** The supplier's wording behind one note. Members only: the fields it comes from are. */
export interface FlavorEvidence {
	code: string;
	quote: string;
	field: string;
}

/** The note fields a catalog row carries under ADR-021, until the SDK types them. */
export interface FlavorFields {
	flavor_notes?: string[] | null;
	flavor_evidence?: FlavorEvidence[] | null;
	flavor_excerpt?: string | null;
}

export function flavorNotesOf(coffee: unknown) {
	const { flavor_notes: codes } = (coffee ?? {}) as FlavorFields;
	return (codes ?? []).flatMap((code) => FLAVOR_NOTE_BY_CODE.get(code) ?? []);
}
