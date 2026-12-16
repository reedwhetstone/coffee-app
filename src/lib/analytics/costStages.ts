export const stages = ['landing', 'edit', 'result', 'catalog', 'offer'] as const;
export const sources = ['direct', 'search', 'referral', 'internal', 'unknown'] as const;
export type Source = (typeof sources)[number];
export const journeyMs = 30 * 60 * 1000;
export const prefix = 'roast_cost_v1_';
export function eventName(source: Source, step: number) {
	return prefix + source + '_' + stages[step];
}
