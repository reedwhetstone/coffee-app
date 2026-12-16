import { test, expect } from './fixtures';

/** These tests run against the suite's local Supabase session and synthetic Parchment fixture. */
test('adding a coffee updates portfolio stock and cost', async ({ page }) => {
	await page.goto('/beans');
	await expect(page.getByRole('heading', { name: 'Coffee portfolio' })).toBeVisible();
	await expect(page.getByText('E2E Ethiopia Guji', { exact: false }).first()).toBeVisible();
	await expect(page.getByText('4.0 lb', { exact: true }).first()).toBeVisible();
	await page.goto('/beans?modal=new');
	await page.getByText('Manual Entry', { exact: true }).click();
	await page.locator('#manual-name-0').fill('Peru Cajamarca');
	await page.locator('#purchased_qty-0').fill('2');
	await page.locator('#bean_cost-0').fill('24');
	await page.locator('#tax_ship_cost').fill('0');
	await page.getByRole('button', { name: 'Add Bean', exact: true }).click();
	await expect(page.getByText('Peru Cajamarca').first()).toBeVisible();
	await expect(page.getByText('6.0 lb', { exact: true }).first()).toBeVisible();
	await expect(page.getByText('$74.00', { exact: true }).first()).toBeVisible();
});

test('roaster can record a roast against a portfolio coffee', async ({ page }) => {
	await page.goto('/roast?modal=new');
	const form = page.getByRole('heading', { name: 'Add New Roast Profile' });
	await expect(form).toBeVisible();
	await page.getByLabel('Batch Name').fill('E2E Evening Roast');
	await page.getByLabel('Roast Date').fill('2026-12-13');
	await page.locator('#coffee_select_0').selectOption('81001');
	await page.locator('#oz_in_0').fill('24');
	await page.locator('#oz_out_0').fill('13');
	const saved = page.waitForResponse(
		(response) =>
			response.url().includes('/api/roast-profiles') && response.request().method() === 'POST'
	);
	// Saving selects the new roast. Leaving for inventory too early aborts its chart reads.
	const [response, chart, settings] = await Promise.all([
		saved,
		page.waitForResponse('**/api/roast-chart-data?*'),
		page.waitForResponse('**/api/roast-chart-settings?*'),
		page.getByRole('button', { name: 'Create Roast Profile' }).click()
	]);
	expect(response.ok(), await response.text()).toBeTruthy();
	for (const read of [chart, settings]) {
		expect(read.ok(), read.url()).toBeTruthy();
		expect(await read.finished(), read.url()).toBeNull();
	}
	await expect(form).toBeHidden();
	await expect(page.getByText(/E2E Evening Roast.*24.*13/).first()).toBeVisible();
	await page.goto('/beans');
	await expect(page.getByText('2.5 lb', { exact: true }).first()).toBeVisible();
});

test('roaster can record a sale against an inventory coffee', async ({ page }) => {
	await page.goto('/profit?modal=new');
	const form = page.getByRole('heading', { name: 'Add New Sale' });
	await expect(form).toBeVisible();
	await page.getByLabel('Coffee Name').selectOption('81001');
	await page.getByLabel('Buyer').fill('E2E Fixture Cafe');
	await page.getByLabel('Amount Sold (oz)').fill('8');
	await page.getByLabel('Sale Price ($)').fill('80');
	const saved = page.waitForResponse(
		(response) => response.url().endsWith('/api/profit') && response.request().method() === 'POST'
	);
	await page.getByRole('button', { name: 'Create Sale' }).click();
	const response = await saved;
	expect(response.ok(), await response.text()).toBeTruthy();
	await expect(form).toBeHidden({ timeout: 10_000 });
	await expect(page.getByRole('heading', { name: 'Profit cockpit' })).toBeVisible();
	await expect(page.getByText('37.5%', { exact: true }).first()).toBeVisible();
});

test('inventory analytics uses the purchase and measured roast yield without writing sales', async ({
	page
}) => {
	const writes: string[] = [];
	page.on('request', (r) => {
		if (r.method() !== 'GET' && r.url().includes('/api/')) writes.push(r.url());
	});
	await page.goto('/beans?coffee=81001&tab=analytics');
	const cost = page.getByRole('region', { name: 'Roasted cost' });
	await expect(cost).toContainText('18.75%');
	await expect(cost).toContainText('$12.31');
	await page.getByLabel('Roast loss (%)').fill('0');
	await expect(cost).toContainText('$10.00');
	await page.getByRole('button', { name: 'Use recorded loss' }).click();
	await expect(cost).toContainText('$12.31');
	await page.getByLabel('Sell price / bag ($)').fill('6');
	await expect(cost).toContainText('-53.8%');
	expect(writes).toEqual([]);
});
