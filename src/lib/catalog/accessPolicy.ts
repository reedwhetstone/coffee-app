/** Catalog discovery controls reserved for any paid app subscription or API tier. */
export const PREMIUM_DISCOVERY_FILTER_KEYS = [
	'type',
	'grade',
	'elevation_masl',
	'appearance',
	// ADR-016 grading filters share this gate.
	'grade_code',
	'peaberry',
	'lab_analyzed',
	'screen_size',
	'moisture_max',
	'score_protocol',
	// Certification and farm-or-producer names.
	'certification',
	'grower'
] as const;

/** Stable URL params that request paid discovery leverage. */
export const PREMIUM_DISCOVERY_QUERY_KEYS = [
	'type',
	'grade',
	'elevation_min_masl',
	'elevation_max_masl',
	'include_unknown_elevation',
	'appearance',
	'grade_code',
	'peaberry',
	'lab_analyzed',
	'screen_min',
	'screen_max',
	'include_unknown_screen',
	'moisture_max',
	'score_protocol',
	'certification',
	'grower'
] as const;

/** Parchment's params for the flavor filter (ADR-021), under the process filters' gate. */
export const FLAVOR_PARCHMENT_PARAMS = ['flavorNote', 'flavorGroup'] as const;

/** Parchment's params for the certification and farm-or-producer filters. */
export const SOURCING_PARCHMENT_PARAMS = [
	'certification',
	'grower',
	'growerMatch',
	'growerCountry'
] as const;
