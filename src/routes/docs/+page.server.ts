import { docsMeta } from '$lib/docs/meta.server';
import type { PageServerLoad } from './$types';
import { DOCS_NAV } from '$lib/docs/content';

export const load: PageServerLoad = async ({ url }) => ({
	meta: docsMeta(url.origin),
	sections: DOCS_NAV
});
