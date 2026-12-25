import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

const LINK = '/catalog?fermentation_time=3_days_or_more';

/** The filters read is the page's first request once its controls respond. */
async function openCatalog(page: Page, path: string) {
	const ready = page.waitForResponse((r) => r.url().includes('/api/catalog/filters'));
	await page.goto(path);
	await ready;
}

test('a member filters by any fermentation time, shares the link and reads the same time everywhere', async ({
	page
}) => {
	await openCatalog(page, '/catalog');
	await page.getByRole('button', { name: /^All filters/ }).click();
	const panel = page.getByRole('dialog', { name: 'Filters' });
	await panel.locator('summary', { hasText: 'Process' }).click();
	const time = panel.getByRole('group', { name: 'Fermentation time' });

	await time.getByRole('button', { name: '3 days or more 1' }).click();
	await expect(panel.getByRole('button', { name: 'Show 1 coffee' })).toBeVisible();
	// A coffee fermented for 12 to 36 hours also counts as under a day.
	await time.getByRole('button', { name: 'Under 1 day 1' }).click();
	await expect(panel.getByRole('button', { name: 'Show 2 coffees' })).toBeVisible();
	await expect(
		panel.getByRole('group', { name: 'Added ingredients' }).getByRole('button', { name: 'Any 1' })
	).toBeVisible();
	await panel.getByRole('button', { name: 'Show 2 coffees' }).click();
	await expect(page).toHaveURL(/fermentation_time=3_days_or_more/);
	await expect(page).toHaveURL(/fermentation_time=under_1_day/);

	await page.waitForLoadState('networkidle');
	const reloaded = page.waitForResponse((r) => r.url().includes('/api/catalog/filters'));
	await page.reload();
	await reloaded;
	await page
		.getByLabel('Active filters')
		.getByRole('button', { name: 'Remove filter: Fermentation time: 3 days or more' })
		.click();
	await expect(page.getByRole('heading', { name: 'Guatemala Lot' })).toHaveCount(0);

	await page.getByRole('button', { name: 'View details for Brazil Lot' }).click();
	const detail = page.getByRole('dialog', { name: 'Brazil Lot' });
	await expect(detail.getByText('Washed, 12 to 36 hours')).toBeVisible();
	await detail.getByRole('tab', { name: 'Taste & Process' }).click();
	await expect(
		detail.getByRole('region', { name: 'Processing' }).getByText('12 to 36 hours')
	).toBeVisible();

	await page.waitForLoadState('networkidle');
	await page.goto('/catalog/compare?ids=1,2');
	const row = (name: string) => page.getByRole('row', { name: new RegExp(`^${name}`) });
	await expect(row('Fermentation time')).toContainText('12 to 36 hours');
	await expect(row('Fermentation time')).toContainText('About 4 days (96 hours)');
	await expect(row('Added ingredients')).toContainText('Not stated');
	await expect(row('Added ingredients')).toContainText('Yeast, fruit');
});

for (const [who, role, cookies] of [
	['a free account', 'viewer', true],
	['a visitor', 'member', false]
] as const) {
	test.describe(who, () => {
		test.use({ role });
		test('sees the filter locked, and a saved link still opens the catalog', async ({ page }) => {
			if (!cookies) await page.context().clearCookies();
			await openCatalog(page, LINK);
			await expect(page.getByRole('heading', { name: 'Brazil Lot' })).toBeVisible();
			await expect(page.getByRole('heading', { name: 'Guatemala Lot' })).toBeVisible();
			await expect(page.getByLabel('Active filters')).toHaveCount(0);

			await page.getByRole('button', { name: /^All filters/ }).click();
			const panel = page.getByRole('dialog', { name: 'Filters' });
			await panel.locator('summary', { hasText: 'Process' }).click();
			await expect(
				panel.getByText('Members filter by method, fermentation, drying and added ingredients.')
			).toBeVisible();
			await expect(panel.getByRole('group', { name: 'Fermentation time' })).toHaveCount(0);
		});
	});
}
