import { test, expect } from './fixtures';
test('signed-out requests cannot read private pages or comparisons', async ({ request }) => {
	for (const path of ['/beans', '/profit', '/roast', '/chat', '/admin', '/dashboard']) {
		const res = await request.get(path, { maxRedirects: 0 });
		expect(res.status(), path).toBe(303);
		expect(res.headers().location).toBe(path === '/dashboard' ? '/auth' : '/catalog');
	}
	expect((await request.get('/api/catalog/compare?ids=1,2')).status()).toBe(401);
});
test('catalog discovery', async ({ page }) => {
	const ready = page.waitForResponse((r) => r.url().includes('/api/catalog/filters'));
	await page.goto('/catalog');
	await expect(page.getByText('Brazil Lot').first()).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Guatemala Lot' })).toBeVisible();
	const search = page.getByRole('searchbox', { name: 'Search coffee names' });
	await ready;
	await search.fill('Brazil');

	await expect(page.getByRole('heading', { name: 'Guatemala Lot' })).toHaveCount(0);
	await page.getByRole('button', { name: 'View details for Brazil Lot' }).click();
	await expect(page.getByRole('dialog', { name: 'Brazil Lot' })).toContainText('Washed');
});
