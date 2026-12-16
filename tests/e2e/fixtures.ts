import { test as base, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
export { expect };
export const test = base.extend({
	storageState: async ({ baseURL }, use, info) => {
		if (info.project.name === 'public') return use({ cookies: [], origins: [] });
		const id = info.file.endsWith('admin.spec.ts')
			? '11111111-1111-4111-8111-111111111698'
			: randomUUID();
		const session = {
			access_token: id,
			refresh_token: id,
			expires_at: Math.floor(Date.now() / 1000) + 3600,
			expires_in: 3600,
			token_type: 'bearer',
			user: { id, email: 'member@example.invalid', app_metadata: {}, user_metadata: {} }
		};
		await use({
			cookies: [
				{
					name: 'sb-127-auth-token',
					value: 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url'),
					domain: new URL(baseURL!).hostname,
					path: '/',
					expires: -1,
					httpOnly: false,
					secure: false,
					sameSite: 'Lax'
				}
			],
			origins: []
		});
	},
	page: async ({ page, baseURL }, use) => {
		const errors: string[] = [];
		await page
			.context()
			.route('**/*', (route) =>
				new URL(route.request().url()).hostname === '127.0.0.1'
					? route.continue()
					: route.fulfill({ status: 204 })
			);
		page.on('pageerror', (error) => errors.push(error.message));
		page.on('response', (r) => {
			if (r.url().startsWith(baseURL + '/') && r.status() >= 500)
				errors.push(r.status() + ' ' + r.url());
		});
		page.on('console', (msg) => {
			if (
				msg.type() === 'error' &&
				(!msg.location().url || msg.location().url.startsWith(baseURL + '/'))
			)
				errors.push(msg.text() + ' ' + msg.location().url);
		});
		await use(page);
		expect(errors, 'Unexpected application errors').toEqual([]);
	}
});
