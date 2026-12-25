import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

const LINK = '/catalog?flavor_group=berry';
const SENTENCE = 'Our fixture lot opens with ripe';

/** The filters read is the page's first request once its controls respond. */
async function openCatalog(page: Page, path: string) {
	const ready = page.waitForResponse((r) => r.url().includes('/api/catalog/filters'));
	await page.goto(path);
	await ready;
}

async function openGuatemalaTaste(page: Page) {
	await page.getByRole('button', { name: 'View details for Guatemala Lot' }).click();
	const detail = page.getByRole('dialog', { name: 'Guatemala Lot' });
	await detail.getByRole('tab', { name: 'Taste & Process' }).click();
	await expect(detail.getByText('Blueberry', { exact: true })).toBeVisible();
	return detail;
}

test('a member filters by group and note, shares the link and reads the supplier sentence', async ({
	page
}) => {
	await openCatalog(page, '/catalog');
	await page.getByRole('button', { name: /^All filters/ }).click();
	const panel = page.getByRole('dialog', { name: 'Filters' });
	const section = panel.locator('[data-catalog-flavor]');
	await section.locator('summary').click();

	await section.getByRole('checkbox', { name: /^Berry/ }).check();
	await expect(panel.getByRole('button', { name: 'Show 1 coffee' })).toBeVisible();
	await section.getByRole('searchbox').fill('almond');
	await section.getByRole('checkbox', { name: /^Almond/ }).check();
	// Any of the selected flavors, so the second one widens the results.
	await expect(panel.getByRole('button', { name: 'Show 2 coffees' })).toBeVisible();
	await panel.getByRole('button', { name: 'Show 2 coffees' }).click();
	await expect(page).toHaveURL(/flavor_group=berry/);
	await expect(page).toHaveURL(/flavor_note=almond/);

	// Reloading while the last reads are in flight would log them as failures.
	await page.waitForLoadState('networkidle');
	const reloaded = page.waitForResponse((r) => r.url().includes('/api/catalog/filters'));
	await page.reload();
	await reloaded;
	const chips = page.getByLabel('Active filters');
	await expect(
		chips.getByRole('button', { name: 'Remove filter: Flavor group: Berry' })
	).toBeVisible();
	await chips.getByRole('button', { name: 'Remove filter: Flavor: Almond' }).click();
	await expect(page.getByRole('heading', { name: 'Brazil Lot' })).toHaveCount(0);

	const detail = await openGuatemalaTaste(page);
	await expect(detail.getByText(SENTENCE)).toBeVisible();
	await expect(detail.locator('strong', { hasText: 'blueberries' })).toBeVisible();
});

test('the note Berry stays apart from the group Berry', async ({ page }) => {
	await openCatalog(page, '/catalog?flavor_note=berry');
	await expect(
		page.getByLabel('Active filters').getByRole('button', {
			name: 'Remove filter: Flavor: Berry (general)'
		})
	).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Guatemala Lot' })).toHaveCount(0);
});

for (const [who, role, cookies] of [
	['a free account', 'viewer', true],
	['a visitor', 'member', false]
] as const) {
	test.describe(who, () => {
		test.use({ role });
		test('sees the notes, and never receives the supplier sentence', async ({ page }) => {
			if (!cookies) await page.context().clearCookies();
			const received: Promise<string>[] = [];
			page.on('response', (r) => {
				if (['document', 'fetch', 'xhr'].includes(r.request().resourceType()))
					received.push(r.text().catch(() => ''));
			});
			await openCatalog(page, LINK);
			// The saved link's flavor filter is dropped, so both coffees are listed.
			await expect(page.getByRole('heading', { name: 'Brazil Lot' })).toBeVisible();
			await expect(page.getByLabel('Active filters')).toHaveCount(0);

			const detail = await openGuatemalaTaste(page);
			await expect(detail.getByText("Members read the supplier's own words")).toBeVisible();
			await page.keyboard.press('Escape');

			await page.getByRole('button', { name: /^All filters/ }).click();
			const section = page.locator('[data-catalog-flavor]');
			await section.locator('summary').click();
			await expect(section.getByText('Members filter by the flavors')).toBeVisible();
			await expect(section.getByRole('checkbox')).toHaveCount(0);

			await page.waitForLoadState('networkidle');
			const bodies = (await Promise.all(received)).join('\n');
			expect(bodies).toContain('Blueberry');
			expect(bodies).not.toContain(SENTENCE);
			expect(bodies).not.toContain('flavor_passages');
		});
	});
}
