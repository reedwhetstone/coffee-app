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

test('public docs expose canonical HTML and Markdown; utility pages stay out of search', async ({
	request,
	baseURL
}) => {
	const sitemap = await (await request.get('/sitemap.xml')).text();
	const urls = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1]);
	expect(urls).toContain(baseURL + '/subscription');
	for (const path of ['/no-cookies', '/auth', '/subscription/success']) {
		expect(urls).not.toContain(baseURL + path);
		const html = await (await request.get(path)).text();
		expect(html).toContain('name="robots" content="noindex, follow"');
	}
	const docs = urls.filter((url) => url.startsWith(baseURL + '/docs'));
	expect(docs).toContain(baseURL + '/docs');
	expect(docs).toContain(baseURL + '/docs/agents/setup');
	for (const url of docs) {
		const res = await request.get(url + '?ref=example', { maxRedirects: 0 });
		expect(res.status(), url).toBe(200);
		const html = await res.text();
		expect(html.match(/<title>/g), url).toHaveLength(1);
		expect(html.match(/<meta name="description"/g), url).toHaveLength(1);
		expect(html.match(/<link rel="canonical"/g), url).toHaveLength(1);
		expect(html).toContain('rel="canonical" href="' + url + '"');
		expect(html).toContain('property="og:url" content="' + url + '"');
		expect(html).toContain('type="text/markdown" href="' + new URL(url).pathname + '.md"');
		const schema = html.match(/<script type="application\/ld\+json">(.+?)<\/script>/);
		expect(JSON.parse(schema![1])).toMatchObject({
			url,
			'@type': url === baseURL + '/docs' ? 'CollectionPage' : 'TechArticle'
		});
	}
});

test('analytics require a new choice, respect refusal and can be withdrawn', async ({ page }) => {
	const requests: string[] = [];
	await page.route(/(va\.vercel-scripts\.com|\/_vercel\/(insights|speed-insights)\/)/, (route) => {
		requests.push(route.request().url());
		return route.fulfill({ contentType: 'application/javascript', body: '' });
	});
	await page.addInitScript(() =>
		localStorage.setItem('cookie-consent', JSON.stringify({ hasConsented: true }))
	);
	await page.goto('/docs');
	await page.getByRole('button', { name: 'Essential only' }).click();
	await page.reload();
	await expect(page.getByRole('dialog', { name: 'Allow optional analytics?' })).toHaveCount(0);
	await page.goto('/privacy#analytics');
	await expect(page.getByText('Optional analytics: off')).toBeVisible();
	expect(requests).toEqual([]);
	await page.getByRole('button', { name: 'Allow analytics' }).click();
	await expect.poll(() => requests.length).toBe(2);
	await page.getByRole('button', { name: 'Turn off analytics' }).click();
	await expect(page.getByText('Optional analytics: off')).toBeVisible();
	await page.reload();
	await expect(page.getByRole('button', { name: 'Allow analytics' })).toBeVisible();
	expect(requests).toHaveLength(2);
});

test('denied storage keeps analytics off and documentation usable', async ({ page }) => {
	await page.addInitScript(() =>
		Object.defineProperty(window, 'localStorage', {
			get() {
				throw new DOMException('Blocked', 'SecurityError');
			}
		})
	);
	await page.goto('/privacy');
	await page.getByRole('button', { name: 'Allow analytics' }).click();
	await expect(page.getByText(/could not save this choice/)).toBeVisible();
	await page.goto('/docs');
	await expect(page.locator('h1')).toBeVisible();
	await expect(page.locator('script[src*="vercel-scripts"],script[src*="/_vercel/"]')).toHaveCount(
		0
	);
});
