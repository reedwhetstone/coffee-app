import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCompareBrief } from '$lib/genui/compareBrief';
import type { CatalogComparison } from '$lib/catalog/compareTypes';

const { compare } = vi.hoisted(() => ({ compare: vi.fn() }));
vi.mock('$lib/server/parchmentClient', () => ({
	createParchmentServerClient: async () => ({ catalog: { compare } })
}));
import { GET } from './+server';

const row = (key: string, label: string, values: (string | null)[]) => ({
	key,
	label,
	group: 'Taste',
	values,
	relation: 'partial',
	bestLotIds: []
});

beforeEach(() =>
	compare.mockReset().mockResolvedValue({
		data: {
			data: {
				quantityLbs: 1,
				bestPriceLotIds: [],
				missingIds: [],
				lots: [
					{ id: 1, name: 'First', source: 'burman', price: {} },
					{ id: 2, name: 'Second', source: 'burman', price: {} }
				],
				rows: [
					row('flavor_notes', 'Flavor notes', ['Lemon, Caramel', null]),
					row('taste_flavor', 'Flavor', ['sparkling citrus (5/5)', 'balanced (3/5)'])
				]
			},
			meta: { maxLots: 6 }
		},
		response: new Response(null, { status: 200 })
	})
);

describe('GET /api/catalog/compare', () => {
	it('asks for flavor notes and leaves the older tasting rows out of the brief', async () => {
		const response = await GET({
			url: new URL('https://app.test/api/catalog/compare?ids=1,2'),
			locals: { principal: { isAuthenticated: true } }
		} as never);
		expect(compare).toHaveBeenCalledWith({ ids: '1,2', quantityLbs: '1', include: 'flavor' });
		const body = (await response.json()) as { data: CatalogComparison };
		const brief = JSON.stringify(buildCompareBrief(body.data));
		expect(brief).toContain('Lemon, Caramel');
		expect(brief).toContain('No flavor notes');
		expect(brief).not.toMatch(/sparkling citrus|balanced|\/5\)/);
	});
});
