import { test, expect } from './fixtures';
test('a member can compare but cannot administer the site', async ({ request }) => {
	const res = await request.get('/admin', { maxRedirects: 0 });
	expect(res.status()).toBe(303);
	expect(res.headers().location).toBe('/dashboard');
	const compare = await request.get('/api/catalog/compare?ids=1,2');
	expect(compare.status()).toBe(200);
	expect((await compare.json()).data.lots.map((lot: { id: number }) => lot.id)).toEqual([1, 2]);
});

test('mobile menu wraps Tab in both directions and returns focus on Escape', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/beans');
	await expect(page.getByRole('heading', { name: 'Coffee portfolio' })).toBeVisible();
	await expect(page.getByText('E2E Ethiopia Guji').first()).toBeVisible();
	const opener = page.getByRole('button', { name: 'Open app menu' });
	await opener.press('Enter');
	const menu = page.getByRole('dialog', { name: 'Menu', exact: true });
	const first = menu.getByRole('button', { name: 'Close navigation panel' });
	const last = menu.getByRole('button', { name: 'Account settings' });
	await expect(first).toBeFocused();
	await page.keyboard.press('Shift+Tab');
	await expect(last).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(first).toBeFocused();
	await page.keyboard.press('Tab');
	await page.keyboard.press('Escape');
	await expect(menu).toBeHidden();
	await expect(opener).toBeFocused();
});
