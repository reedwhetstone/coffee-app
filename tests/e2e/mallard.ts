import { mockInventory, mockRows } from './flavorMock';

/** Isolated, synthetic Parchment responses for Mallard browser journeys. */
const coffee = {
	id: 81001,
	stocked: true,
	purchased_qty_lbs: 5,
	bean_cost: 42,
	tax_ship_cost: 8,
	purchase_date: '2026-12-01',
	coffee_catalog: {
		name: 'E2E Ethiopia Guji',
		source: 'Fixture Farm',
		country: 'Ethiopia',
		process: 'Washed'
	}
};
const roast = {
	roast_id: 82001,
	coffee_id: coffee.id,
	coffee_name: 'E2E Ethiopia Guji',
	batch_id: '83001',
	batch_name: 'E2E Morning Roast',
	roast_date: '2026-12-10',
	oz_in: 16,
	oz_out: 13,
	roast_notes: 'Synthetic browser fixture',
	roast_targets: null,
	roast_events: [],
	roast_temperatures: [],
	last_updated: '2026-12-13T12:00:00Z',
	user: 'e2e-fixture-user'
};
type Row = Record<string, unknown>;
interface Account {
	roasts: (typeof roast)[];
	sales: Row[];
	orders: Map<string, Row>;
	inventory: (typeof coffee)[];
}
const accounts = new Map<string, Account>();

// Only model the responses read by these journeys. Every test has a fresh identity.
export function mallard(id: string, url: URL, method: string, body: Row) {
	if (!accounts.has(id))
		accounts.set(id, {
			roasts: [roast],
			sales: [],
			orders: new Map(),
			inventory: mockRows ? (mockInventory(coffee) as unknown as (typeof coffee)[]) : [coffee]
		});
	const { roasts, sales, orders, inventory } = accounts.get(id)!;
	const path = url.pathname;
	const roasted = roasts.reduce((sum, row) => sum + row.oz_in, 0);
	const purchased = inventory.reduce((sum, row) => sum + row.purchased_qty_lbs, 0);
	const cost = inventory.reduce((sum, row) => sum + row.bean_cost + row.tax_ship_cost, 0);
	if (method === 'GET') {
		if (path === '/v1/inventory')
			return {
				data: inventory.map((row) => ({
					...row,
					roast_profiles: roasts.filter((r) => r.coffee_id === row.id)
				})),
				pagination: { offset: 0, limit: 50, total: inventory.length, hasNext: false },
				portfolio: {
					summary: {
						totalCount: inventory.length,
						value: cost,
						purchasedLbs: purchased,
						remainingLbs: purchased - roasted / 16,
						stockedCount: inventory.length,
						avgCost: cost / purchased
					},
					sources: {},
					uniqueValues: {
						sources: [],
						continents: [],
						countries: [],
						arrivalDates: [],
						purchaseDates: []
					},
					ownerTotal: inventory.length
				}
			};
		for (const profile of roasts) {
			const detail = '/v1/roasts/' + profile.roast_id;
			if (path === detail) return { data: profile };
			if (path === detail + '/chart-data') return { data: { series: [], events: [] } };
		}
		if (path === '/v1/roasts')
			return {
				data: roasts,
				meta: {
					totals: { roasts: roasts.length, batches: roasts.length, average_loss_percent: 18.75 }
				}
			};
		if (path === '/v1/sales') return { data: sales };
		if (path === '/v1/profit')
			return {
				data: [
					{
						...coffee,
						coffee_name: roast.coffee_name,
						purchased_qty_oz: 80,
						total_sales: 0,
						oz_sold: 0,
						profit: -50,
						oz_in: 16,
						oz_out: 13,
						profit_margin: 0,
						wholesale: false
					}
				]
			};
	}
	if (method !== 'POST') return;
	const manual = '/v1/inventory/manual-batches/';
	if (path === manual + 'reservations') {
		const batchId = String(body.batchId);
		orders.set(batchId, body);
		return { data: { batchId, status: 'accepted', result: null, error: null, updatedAt: null } };
	}
	if (path.startsWith(manual) && path.endsWith('/commit')) {
		const batchId = path.split('/').at(-2)!;
		const order = orders.get(batchId);
		if (!order) return;
		const items = (order.items as Row[]).map((item) => {
			const resource = {
				...coffee,
				id: 81000 + inventory.length + 1,
				coffee_catalog: { ...coffee.coffee_catalog, name: String((item.manualCoffee as Row).name) },
				purchased_qty_lbs: Number(item.qty),
				bean_cost: Number(item.cost),
				tax_ship_cost: Number(order.taxShipTotal)
			};
			inventory.push(resource);
			return { rowId: item.rowId, resource };
		});
		return {
			data: {
				batchId,
				status: 'completed',
				result: { batchId, items },
				error: null,
				updatedAt: null
			}
		};
	}
	if (path === '/v1/roasts/batches') {
		const profiles = (body.items as Row[]).map((item, index) => ({
			...roast,
			roast_id: 82100 + index,
			batch_id: '83002',
			coffee_id: Number(item.coffeeId),
			batch_name: String(body.batchName),
			roast_date: String(body.roastDate),
			oz_in: Number(item.ozIn),
			oz_out: Number(item.ozOut)
		}));
		roasts.unshift(...profiles);
		return { data: { batchName: body.batchName, profiles } };
	}
	if (path === '/v1/sales') {
		const sale = {
			id: 84001,
			green_coffee_inv_id: body.greenCoffeeInvId,
			coffee_name: roast.coffee_name,
			oz_sold: body.ozSold,
			price: body.price,
			buyer: body.buyer,
			sell_date: body.sellDate,
			batch_id: null,
			roast_id: null,
			batch_name: null,
			purchase_date: coffee.purchase_date,
			user: id,
			wholesale: false
		};
		sales.push(sale);
		return { data: sale };
	}
}
