export const stages = ['landing', 'edit', 'result', 'catalog', 'offer'] as const;
// Counted once each, outside the ordered quote funnel. One visit can do both.
export const handoffs = ['example_catalog', 'example_offer', 'any_offer'] as const;
export const sources = ['direct', 'search', 'referral', 'internal', 'unknown'] as const;
export type Source = (typeof sources)[number];
export const journeyMs = 30 * 60 * 1000;
export type Stage = (typeof stages)[number];
export type Handoff = (typeof handoffs)[number];
