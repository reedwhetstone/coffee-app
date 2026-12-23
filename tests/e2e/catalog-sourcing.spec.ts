import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

const LINK =
	'/catalog?certification=Organic&grower=Finca+La+Esperanza&grower_match=exact&grower_country=Guatemala';

/** The filters read is the page's first request once its controls respond. */
async function openCatalog(page: Page, path: string) {
	const ready = page.waitForResponse((r) => r.url().includes('/api/catalog/filters'));
	await page.goto(path);
	await ready;
}

test('a member filters by farm and certification, shares the link and sees both on the coffee', async ({
	page
}) => {
	const nameReads: string[] = [];
	page.on('request', (request) => {
		if (request.url().includes('growers=1')) nameReads.push(request.url());
	});
	await openCatalog(page, '/catalog');
	await expect(page.getByRole('heading', { name: 'Brazil Lot' })).toBeVisible();
	await page.getByRole('button', { name: /^All filters/ }).click();
	const panel = page.getByRole('dialog', { name: 'Filters' });
	await expect(panel.getByRole('heading', { name: 'Filters' })).toBeVisible();
	expect(nameReads).toHaveLength(0);

	await panel.locator('summary', { hasText: 'Farm or producer' }).click();
	const box = panel.getByRole('combobox', { name: 'Farm or producer' });
	await box.fill('esperan');
	await expect(panel.getByRole('listbox').getByRole('option')).toHaveCount(4);
	await panel.getByRole('option', { name: /Finca La Esperanza.*Guatemala/ }).click();
	await expect(panel.locator('[data-grower-selection]')).toHaveText(
		'Finca La Esperanza (Guatemala)'
	);
	await panel.locator('summary', { hasText: 'Certification' }).click();
	await panel.getByRole('checkbox', { name: /Organic/ }).check();
	await expect(panel.getByRole('button', { name: 'Show 1 coffee' })).toBeVisible();
	await panel.getByRole('button', { name: 'Show 1 coffee' }).click();
	await expect(page).toHaveURL(new RegExp(LINK.replace(/[?+]/g, '\\$&')));

	// Reloading while the last reads are in flight would log them as failures.
	await page.waitForLoadState('networkidle');
	const reloaded = page.waitForResponse((r) => r.url().includes('/api/catalog/filters'));
	await page.reload();
	await reloaded;
	const chips = page.getByLabel('Active filters');
	await expect(
		chips.getByRole('button', {
			name: 'Remove filter: Farm or producer: Finca La Esperanza (Guatemala)'
		})
	).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Brazil Lot' })).toHaveCount(0);

	await page.getByRole('button', { name: 'View details for Guatemala Lot' }).click();
	const detail = page.getByRole('dialog', { name: 'Guatemala Lot' });
	await expect(detail.getByText('Beneficio San Miguel')).toBeVisible();
	await expect(detail.getByText('Organic, Fair Trade')).toBeVisible();
	await page.keyboard.press('Escape');

	await chips.getByRole('button', { name: 'Clear all' }).click();
	await expect(page.getByRole('heading', { name: 'Brazil Lot' })).toBeVisible();
	await expect(page).not.toHaveURL(/grower|certification/);
});

test.describe('a free account', () => {
	test.use({ role: 'viewer' });
	test('opens a shared farm link without the filters and sees them locked', async ({ page }) => {
		await openCatalog(page, LINK);
		await expect(page.getByRole('heading', { name: 'Brazil Lot' })).toBeVisible();
		await expect(page.getByText('Some requested filters were not applied')).toBeVisible();
		await expect(page.getByLabel('Active filters')).toHaveCount(0);
		await page.getByRole('button', { name: /^All filters/ }).click();
		const section = page.locator('[data-catalog-grower]');
		await section.locator('summary').click();
		await expect(section.getByText('Members search by farm')).toBeVisible();
		await expect(section.getByRole('combobox')).toHaveCount(0);
	});
});
