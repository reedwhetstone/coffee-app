/** MOCKUP ONLY. Usage: FLAVOR_MOCK_ROWS=… FLAVOR_MOCK_OUT=dir pnpm exec tsx tests/e2e/flavorMock.capture.ts [name…] */
import { chromium, type Locator, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { mockRows, rowsFor } from './flavorMock';

const base = 'http://127.0.0.1:5187';
const out = process.env.FLAVOR_MOCK_OUT!;
const only = process.argv.slice(2);
const DESKTOP = { width: 1440, height: 1000 };
const PHONE = { width: 390, height: 844 };
type Role = 'visitor' | 'viewer' | 'member';
const browser = await chromium.launch({ channel: 'chrome' });

async function shot(
	name: string,
	role: Role,
	viewport: { width: number; height: number },
	run: (page: Page) => Promise<Locator | { clip: [number, number, number, number] }>
) {
	if (only.length && !only.some((entry) => name.startsWith(entry))) return;
	const context = await browser.newContext({
		viewport,
		deviceScaleFactor: 2,
		colorScheme: process.env.FLAVOR_MOCK_DARK ? 'dark' : 'light'
	});
	if (role !== 'visitor') {
		const id = role === 'viewer' ? '00000000' + randomUUID().slice(8) : randomUUID();
		const session = {
			access_token: id,
			refresh_token: id,
			expires_at: Math.floor(Date.now() / 1000) + 3600,
			expires_in: 3600,
			token_type: 'bearer',
			user: { id, email: 'member@example.invalid', app_metadata: {}, user_metadata: {} }
		};
		await context.addCookies([
			{
				name: 'sb-127-auth-token',
				value: 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url'),
				url: base
			}
		]);
	}
	await context.route('**/*', (route) =>
		new URL(route.request().url()).hostname === '127.0.0.1'
			? route.fallback()
			: route.fulfill({ status: 204 })
	);
	const page = await context.newPage();
	page.on('pageerror', (error) => console.log(name, 'PAGEERROR', error.message));
	try {
		const target = await run(page);
		await page.waitForTimeout(900);
		// Floating chat button, cookie notice and sticky header would sit on top of the pictures.
		if (/^(grid|home|compare)/.test(name))
			await page.evaluate(() => {
				for (const element of document.querySelectorAll<HTMLElement>('body *'))
					if (/fixed|sticky/.test(getComputedStyle(element).position) && !element.closest('table'))
						element.style.visibility = 'hidden';
			});
		const path = `${out}/${name}.png`;
		if ('clip' in target) {
			const [x, y, width, height] = target.clip;
			await page.screenshot({ path, clip: { x, y, width, height } });
		} else await target.screenshot({ path });
		console.log('ok', name);
	} catch (error) {
		await page.screenshot({ path: `${out}/${name}.FAIL.png` });
		console.log('FAIL', name, String(error).slice(0, 300));
	}
	await context.close();
}

async function open(page: Page, path: string) {
	await page.goto(base + path);
	await page.waitForLoadState('networkidle');
}
const grid = (page: Page) => page.locator('div.grid:has(> article)').first();

for (const [size, viewport] of [
	['desktop', DESKTOP],
	['phone', PHONE]
] as const) {
	await shot(`grid-${size}`, 'member', viewport, async (page) => {
		await open(page, '/catalog');
		return grid(page);
	});
	await shot(`home-${size}`, 'visitor', viewport, async (page) => {
		await open(page, '/');
		return page.locator('section[aria-labelledby=live-market-heading] div.grid:has(> article)');
	});
	for (const [label, id, role] of [
		['five', 14750, 'member'],
		['long', 14640, 'member'],
		['one', 1021, 'member'],
		['none', 12001, 'member'],
		['visitor', 14750, 'visitor']
	] as const) {
		for (const option of process.env.FLAVOR_MOCK_STATE === 'before' ? [''] : ['A', 'B']) {
			await shot(`detail-${label}${option}-${size}`, role, viewport, async (page) => {
				const row = mockRows!.find((entry) => entry.id === id)!;
				await page.addInitScript((value) => {
					(window as unknown as Record<string, unknown>).__flavorDetail = value;
				}, option);
				// The panel opens from any grid card; put the wanted coffee in the grid.
				await page.route('**/api/catalog?*', (route) => route.continue());
				await open(page, `/catalog?coffee=${id}`);
				const panel = page.getByRole('dialog', { name: String(row.name) });
				if (!(await panel.isVisible()))
					await page.getByRole('button', { name: `View details for ${row.name}` }).click();
				await panel.getByRole('tab', { name: 'Taste & Process' }).click();
				return panel;
			});
		}
	}
	await shot(`compare-${size}`, 'member', viewport, async (page) => {
		await open(page, '/catalog/compare?ids=14750,14229,12001&quantityLbs=5');
		return page.getByRole('table', { name: 'Coffee comparison' }).locator('..');
	});
	for (const [label, id] of [
		['cupped', 81001],
		['uncupped', 81002]
	] as const)
		await shot(`beans-${label}-${size}`, 'member', { ...viewport, height: 1500 }, async (page) => {
			await open(page, `/beans?coffee=${id}&tab=cupping`);
			return page.locator('[data-coffee-detail-scroll-region]');
		});
	await shot(`beansform-${size}`, 'member', { ...viewport, height: 2300 }, async (page) => {
		await open(page, '/beans?coffee=81001&tab=cupping');
		await page.getByRole('button', { name: 'Edit Cupping Notes' }).click();
		return page.locator('.cupping-notes-form');
	});
	await shot(`formnotes-${size}`, 'member', { ...viewport, height: 1400 }, async (page) => {
		await open(page, '/beans?coffee=81001&tab=cupping');
		await page.getByRole('button', { name: 'Edit Cupping Notes' }).click();
		const preview = page.getByRole('heading', { name: 'Live Preview' }).locator('../..');
		await preview.scrollIntoViewIfNeeded(); // the chart loads when it is seen
		await preview.locator('svg circle').first().waitFor();
		return preview;
	});
	await shot(`chat-${size}`, 'member', { ...viewport, height: 1100 }, async (page) => {
		await page.route('**/api/chat', async (route) => {
			const coffees = [14750, 12001, 2008].map((id) => rowsFor(true).find((r) => r.id === id));
			const events = [
				{ type: 'start', messageId: 'mock-answer' },
				{ type: 'start-step' },
				{ type: 'tool-input-start', toolCallId: 's1', toolName: 'coffee_catalog_search' },
				{
					type: 'tool-input-available',
					toolCallId: 's1',
					toolName: 'coffee_catalog_search',
					input: {}
				},
				{ type: 'tool-output-available', toolCallId: 's1', output: { coffees } },
				{ type: 'text-start', id: 't' },
				{
					type: 'text-delta',
					id: 't',
					delta: 'Here are three in-stock coffees under $11 a pound.'
				},
				{ type: 'text-end', id: 't' },
				{ type: 'finish' }
			];
			await route.fulfill({
				status: 200,
				headers: {
					'content-type': 'text/event-stream',
					'x-vercel-ai-ui-message-stream': 'v1'
				},
				body: events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('') + 'data: [DONE]\n\n'
			});
		});
		await open(page, '/chat');
		const composer = page.getByRole('textbox', { name: /message cherry/i });
		await composer.fill('Show me three coffees under $11 a pound');
		await page.getByRole('button', { name: 'Send message' }).click();
		await page.getByText('Here are three in-stock coffees').waitFor();
		const cards = page.getByRole('region', { name: 'Coffee results' }).locator('article').first();
		await page.waitForTimeout(800);
		if (!(await cards.isVisible()))
			await page
				.getByRole('button', { name: /on canvas|canvas 1/i })
				.first()
				.click();
		await cards.waitFor();
		return { clip: [0, 0, viewport.width, 1100] };
	});
	for (const [label, role] of [
		['member', 'member'],
		['locked', 'viewer']
	] as const)
		await shot(`filter-${label}-${size}`, role, { ...viewport, height: 1100 }, async (page) => {
			await open(page, '/catalog');
			await page
				.getByRole('button', { name: /filters/i })
				.first()
				.click();
			const panel = page.getByRole('dialog', { name: 'Filters' });
			await panel.waitFor();
			for (const title of ['Origin and supplier', 'Process']) {
				const summary = panel.locator('summary', { hasText: new RegExp(`^${title}$`) });
				if (await summary.locator('..').evaluate((el) => (el as HTMLDetailsElement).open))
					await summary.click();
			}
			const flavor = panel.locator('[data-catalog-flavor]');
			if (await flavor.count()) {
				await flavor.locator('summary').first().click();
				if (role === 'member') {
					await flavor.getByRole('button', { name: 'Show Berry notes' }).click();
					await flavor.getByRole('checkbox', { name: /^Blueberry/ }).check();
					await page.mouse.move(5, 5);
					await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
				}
			}
			return panel;
		});
}
await browser.close();
