export const stages = ['landing', 'edit', 'result', 'catalog', 'offer'] as const;
export const sources = ['direct', 'search', 'referral', 'internal', 'unknown'] as const;
export type Source = (typeof sources)[number];
export const journeyMs = 30 * 60 * 1000;
export type Stage = (typeof stages)[number];
