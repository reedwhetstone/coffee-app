/** MOCKUP ONLY. Usage: PROCESS_MOCK_OUT=dir pnpm exec tsx tests/e2e/processMock.capture.ts [name…] */
import { chromium, type Locator, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const base = 'http://127.0.0.1:5187';
const out = process.env.PROCESS_MOCK_OUT!;
const before = process.env.PROCESS_MOCK_STATE === 'before';
const only = process.argv.slice(2);
type Role = 'visitor' | 'viewer' | 'member';
const browser = await chromium.launch({ channel: 'chrome' });

async function shot(
	name: string,
	role: Role,
	width: number,
	run: (page: Page) => Promise<Locator>
) {
	if (only.length && !only.some((entry) => name.startsWith(entry))) return;
	const context = await browser.newContext({
		viewport: { width, height: 1000 },
		deviceScaleFactor: 2,
		colorScheme: 'light'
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
	page.on('pageerror', (error) => console.log(name, 'PAGEERROR', error.message.slice(0, 200)));
	try {
		const target = await run(page);
		await page.waitForTimeout(700);
		await target.screenshot({ path: `${out}/${name}.png` });
		console.log('ok', name);
	} catch (error) {
		await page.screenshot({ path: `${out}/${name}.FAIL.png` }).catch(() => {});
		console.log('FAIL', name, String(error).slice(0, 300));
	}
	await context.close();
}

async function open(page: Page, path: string) {
	await page.goto(base + path);
	await page.waitForLoadState('networkidle');
}

/** Grow or shrink the window until the panel's content just fits: a phone sheet takes only a share. */
async function fit(page: Page, scroller: Locator) {
	for (let pass = 0; pass < 6; pass++) {
		const extra = await scroller.evaluate((el) => {
			el.scrollTop = 0;
			const last = el.lastElementChild!.getBoundingClientRect().bottom + 20;
			return Math.ceil(last - el.getBoundingClientRect().bottom);
		});
		if (Math.abs(extra) < 3) return;
		const { width, height } = page.viewportSize()!;
		await page.setViewportSize({ width, height: height + extra });
		await page.waitForTimeout(150);
	}
}

const COFFEES = {
	rich: [584, 'member'],
	added: [7361, 'member'],
	method: [3390, 'member'],
	none: [13647, 'member'],
	visitor: [584, 'visitor']
} as const;

for (const [size, width] of [
	['desktop', 1440],
	['phone', 390]
] as const) {
	for (const tab of ['Taste & Process', 'Overview']) {
		for (const [label, [id, role]] of Object.entries(COFFEES)) {
			const name = `${tab === 'Overview' ? 'overview' : 'detail'}-${label}-${size}`;
			await shot(name, role, width, async (page) => {
				await open(page, `/catalog?coffee=${id}`);
				const panel = page.getByRole('dialog').filter({ has: page.getByRole('tablist') });
				await panel.waitFor();
				await panel.getByRole('tab', { name: tab }).click();
				await fit(page, panel.locator('[data-coffee-detail-scroll-region]'));
				return panel;
			});
		}
	}
	for (const [label, role] of [
		['member', 'member'],
		['locked', 'viewer']
	] as const)
		await shot(`filter-${label}-${size}`, role, width, async (page) => {
			await open(page, '/catalog');
			await page
				.getByRole('button', { name: /filters/i })
				.first()
				.click();
			const panel = page.getByRole('dialog', { name: 'Filters' });
			await panel.waitFor();
			const wanted = ['Process', 'Transparency'];
			for (const details of await panel.locator('details').all()) {
				const summary = details.locator('summary').first();
				const title = (await summary.innerText()).trim();
				const isOpen = await details.evaluate((el) => (el as HTMLDetailsElement).open);
				if (isOpen !== wanted.includes(title)) await summary.click();
			}
			if (role === 'member' && !before)
				await panel.getByRole('button', { name: /^1 to 3 days/ }).click();
			await page.mouse.move(5, 5);
			await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
			await fit(page, panel.locator('[data-catalog-filter-panel] > div').first());
			return panel;
		});
	await shot(`compare-${size}`, 'member', width, async (page) => {
		await open(page, '/catalog/compare?ids=584,7361,3390&quantityLbs=5');
		await page.addStyleTag({ content: '.fixed{visibility:hidden}' });
		return page.getByRole('table', { name: 'Coffee comparison' }).locator('../..');
	});
	for (const [label, role] of [
		['full', 'member'],
		['free', 'viewer']
	] as const)
		await shot(`analytics-${label}-${size}`, role, width, async (page) => {
			await page.goto(base + '/analytics');
			const section = page.locator(before ? '#disclosure-index' : '#listing-trends');
			await section.locator('svg').first().waitFor({ timeout: 15000 });
			await page.addStyleTag({ content: '.fixed,.sticky{visibility:hidden}' });
			return section;
		});
	await shot(`menu-${size}`, 'member', width, async (page) => {
		await page.goto(base + '/analytics');
		await page.getByRole('button', { name: /menu/i }).first().click();
		return page.locator('body');
	});
}
await browser.close();
