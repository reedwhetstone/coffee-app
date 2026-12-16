import { render, screen } from '@testing-library/svelte';
import { expect, it } from 'vitest';
import type { InventoryWithCatalog } from '$lib/types/component.types';
import AnalyticsTab from './AnalyticsTab.svelte';

function bean(overrides: Record<string, unknown> = {}) {
	return {
		id: 123,
		purchased_qty_lbs: 5,
		bean_cost: 45,
		tax_ship_cost: 5,
		coffee_catalog: null,
		roast_profiles: [
			{ oz_in: 16, oz_out: 12 },
			{ oz_in: 32, oz_out: 28 },
			{ oz_in: 8, oz_out: null }
		],
		...overrides
	} as unknown as InventoryWithCatalog;
}
it('uses paired weights for yield but counts every known input for utilization', () => {
	render(AnalyticsTab, { selectedBean: bean(), role: 'member' });
	expect(screen.getByText('70.0%')).toBeTruthy();
	expect(screen.getByText('$15.00')).toBeTruthy();
	expect(screen.getByText('$12.00')).toBeTruthy();
	expect(screen.getByText(/Recorded loss: 16.67%/)).toBeTruthy();
});
it('does not replace missing purchase cost with shipping or the listed price', () => {
	render(AnalyticsTab, {
		selectedBean: bean({ bean_cost: null, coffee_catalog: { stocked: true, cost_lb: 22 } }),
		role: 'member'
	});
	expect(screen.queryByText('Roasted cost')).toBeNull();
	expect(screen.getByText(/Record a purchase weight/)).toBeTruthy();
	expect(screen.queryByText('Market comparison')).toBeNull();
});
it('marks a scenario before freight and distinguishes inaccessible roast history', () => {
	render(AnalyticsTab, { selectedBean: bean({ tax_ship_cost: null }), role: 'viewer' });
	expect(screen.getAllByText('Unavailable')).toHaveLength(2);
	expect(screen.getByText(/example 15% loss/)).toBeTruthy();
	expect(screen.getByText(/Costs exclude unrecorded/)).toBeTruthy();
});
it('keeps the scenario off the shared portfolio', () => {
	render(AnalyticsTab, { selectedBean: bean(), role: 'member', sharedView: true });
	expect(screen.queryByRole('region', { name: 'Bag margin scenario' })).toBeNull();
});
