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
	const opener = page.getByRole('button', { name: 'View details for Brazil Lot' });
	await opener.press('Enter');
	const detail = page.getByRole('dialog', { name: 'Brazil Lot' });
	await expect(detail).toContainText('Washed');
	await expect(detail.locator('button').first()).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(detail).toBeHidden();
	await expect(opener).toBeFocused();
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

test('roasted cost calculator: private local quote to stocked catalog', async ({
	page,
	request,
	baseURL
}) => {
	const path = '/tools/green-to-roasted-cost';
	const html = await (await request.get(path)).text();
	expect(html).toContain('rel="canonical" href="' + baseURL + path + '"');
	expect(html).toContain('$8.00 per roasted pound');
	expect(await (await request.get('/')).text()).toContain('href="' + path + '"');
	await page.setViewportSize({ width: 375, height: 812 });
	await page.goto(path);
	await page.getByRole('button', { name: 'Essential only' }).click();
	const result = page.getByRole('region', { name: 'Cost estimate' });
	await expect(result).toContainText('$8.00');
	await expect(page.getByRole('region', { name: 'Bag margin scenario' })).toContainText(
		'Cost of one 12 oz bag'
	);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
	const sent: string[] = [];
	page.on('request', (req) => sent.push(req.url(), req.postData() ?? ''));
	await page.getByLabel('Total shipping').fill('');
	await expect(result).toContainText('Before shipping');
	await page.getByLabel('Total shipping').fill('0');
	await expect(result).toContainText('Shipping included');
	await page.getByLabel('Roast loss').fill('100');
	await expect(result).not.toContainText('$');
	await page.getByRole('button', { name: 'Reset example' }).click();
	await page.getByRole('radio', { name: 'Per pound' }).focus();
	await page.keyboard.press('ArrowRight');
	const lot = page.getByLabel('Lot price');
	await expect(lot).toHaveValue('');
	await lot.fill('60');
	await expect(result).toContainText('$8.00');
	await lot.fill('1234.56');
	await expect(result).toContainText('$146.18');
	expect(page.url()).toBe(baseURL + path);
	const saved = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
	expect(saved).not.toContain('1234.56');
	await page.getByRole('link', { name: 'Browse live offers' }).click();
	await expect(page).toHaveURL(baseURL + '/catalog');
	await expect(page.getByRole('button', { name: 'View details for Brazil Lot' })).toBeVisible();
	await expect(
		page.getByRole('link', { name: 'Calculate cost per roasted pound' })
	).toHaveAttribute('href', path);
	expect(sent.join(' ')).not.toMatch(/1234\.56|146\.18/);
});

test('public catalog pricing uses the selected coffee and updates bag economics', async ({
	page
}) => {
	await page.goto('/catalog');
	await page.getByRole('button', { name: 'Essential only' }).click();
	await page.getByRole('button', { name: 'View details for Brazil Lot' }).click();
	await page.getByRole('tab', { name: 'Pricing' }).click();
	const cost = page.getByRole('region', { name: 'Roasted cost' });
	await expect(cost).toContainText('Before shipping');
	await page.getByLabel('Order weight (lb)').fill('10');
	await page.getByLabel('Shipping ($)').fill('15');
	await expect(cost).toContainText('$10.00');
	await page.getByLabel('Roasting / lb ($)').fill('2');
	await page.getByLabel('Packaging / bag ($)').fill('1');
	await page.getByLabel('Sell price / bag ($)').fill('20');
	await expect(cost).toContainText('50.0%');
});

test('bag cost follows the coffee quote, not a second coffee entry', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await page.goto('/tools/green-to-roasted-cost');
	await page.getByRole('button', { name: 'Essential only' }).click();
	const bag = page.getByRole('region', { name: 'Bag margin scenario' });
	await bag.getByLabel('Bag size (oz)').fill('10');
	await bag.getByLabel('Roasting / lb ($)').fill('6');
	await bag.getByLabel('Packaging / bag ($)').fill('.5');
	await bag.getByLabel('Sell price / bag ($)').fill('22');
	for (const text of [
		'$8.00 per roasted lb',
		'Cost of one 10 oz bag',
		'Coffee ($8.00 × 0.625 lb)',
		'$5.00',
		'$3.75',
		'$0.50',
		'$9.25',
		'$12.75',
		'58.0%',
		'For a 50% margin, charge at least $18.50 per bag.'
	]) {
		await expect(bag).toContainText(text);
	}
	await page.getByLabel('Total shipping').fill('25');
	await expect(bag).toContainText('$10.00 per roasted lb');
	await expect(bag).toContainText('$10.50');
	await bag.getByLabel('Sell price / bag ($)').clear();
	await expect(bag).toContainText('$10.50');
	await bag.getByRole('button', { name: 'Reset bag inputs' }).click();
	await expect(bag).toContainText('$10.00 per roasted lb');
	await expect(bag).toContainText('Cost of one 12 oz bag');
	await page.getByLabel('Green weight').clear();
	await expect(bag).not.toContainText('Total cost per bag');
	await expect(bag).not.toContainText('$10.00');
});
