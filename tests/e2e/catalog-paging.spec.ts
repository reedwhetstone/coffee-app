import { expect, test } from './fixtures';

const pastEnd = 'This page is past the end of the list';

for (const [who, cookies] of [
	['a member', true],
	['a visitor', false]
] as const) {
	test.describe(who, () => {
		if (!cookies) test.use({ storageState: { cookies: [], origins: [] } });

		test('gets back to the coffees from a page past the last one', async ({ page }) => {
			await page.goto('/catalog?name=Brazil&page=9');
			await expect(page.getByRole('heading', { name: pastEnd })).toBeVisible();
			await expect(page.getByText('1 coffee is on an earlier page.')).toBeVisible();
			// The filters are not the reason, so none is offered for removal.
			await expect(page.getByText('No coffees match these filters')).toHaveCount(0);

			await page.waitForLoadState('networkidle');
			await page.getByRole('button', { name: 'Go to the first page' }).click();
			await expect(page.getByRole('heading', { name: 'Brazil Lot' })).toBeVisible();
			await expect(page.getByRole('heading', { name: pastEnd })).toHaveCount(0);
			await expect(page).toHaveURL(/\/catalog\?name=Brazil$/);
		});
	});
}
