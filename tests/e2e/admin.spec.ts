import { test, expect } from './fixtures';

test('admin reports fit under the mobile app header without duplicate identity or chat controls', async ({
	page
}) => {
	await page.route('**/api/admin/billing-entitlement-discrepancies', (route) =>
		route.fulfill({
			json: {
				summary: {
					totalDiscrepancies: 0,
					totalTrackedAccounts: 12,
					checkedAt: '2026-12-16T19:17:00Z'
				},
				discrepancies: []
			}
		})
	);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/admin');
	await expect(page.getByText('No entitlement discrepancies found.')).toBeVisible();
	await expect(page.getByText(/PostHog reporting is not connected/)).toBeVisible();
	const report = page.getByRole('region', { name: 'Calculator to catalog' });
	for (const width of [390, 320, 430]) {
		await page.setViewportSize({ width, height: 844 });
		const bounds = await report.boundingBox();
		const menu = await page.getByRole('button', { name: 'Open app menu' }).boundingBox();
		expect(bounds!.y).toBeGreaterThan(menu!.y + menu!.height);
		expect(
			await page
				.locator('main')
				.getByText(/member@example.invalid/)
				.count()
		).toBe(0);
		await expect(page.locator('main').getByRole('button', { name: 'Refresh' })).toBeVisible();
		await expect(page.locator('button[title*="Ctrl+K"]')).toBeHidden();
		expect(
			await page
				.locator('main section')
				.evaluateAll((nodes) =>
					nodes.every(
						(n) =>
							n.scrollWidth <= n.clientWidth + 1 && n.getBoundingClientRect().right <= innerWidth
					)
				)
		).toBe(true);
	}
	await page.getByText('How visits are counted').click();
	await expect(page.getByText(/We count opted-in/)).toBeVisible();
	await page.setViewportSize({ width: 1280, height: 900 });
	await expect(page.getByRole('heading', { name: 'Admin Dashboard' })).toBeVisible();
});
