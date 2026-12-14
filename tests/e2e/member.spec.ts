import { test, expect } from './fixtures';
test('a member can compare but cannot administer the site', async ({ request }) => {
	const res = await request.get('/admin', { maxRedirects: 0 });
	expect(res.status()).toBe(303);
	expect(res.headers().location).toBe('/dashboard');
	const compare = await request.get('/api/catalog/compare?ids=1,2');
	expect(compare.status()).toBe(200);
	expect((await compare.json()).data.lots.map((lot: { id: number }) => lot.id)).toEqual([1, 2]);
});
